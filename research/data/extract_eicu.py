"""
Extracts real (deidentified) eICU Collaborative Research Database into the
canonical stays.csv / hourly.csv / events.csv schema that
synthetic_generator.py produces. Every downstream stage (labeling, features,
train, validate, SHAP) then runs UNMODIFIED against real data via
VERITAS_DATA_SOURCE=real_demo (config.py).

Works for BOTH the small demo subset AND the full credentialed eICU: the
high-volume vital tables (vitalPeriodic ~150M rows, vitalAperiodic) plus lab
and medication are read in CHUNKS and reduced (filter / hourly-bucket) before
anything is held whole, so peak memory stays bounded. Streaming reproduces the
whole-file result exactly (verified on the demo with a tiny chunk size).

Configure via env vars (defaults target the full download):
    EICU_RAW_DIR       folder under research/data/ to read   (default: eicu_full)
    EICU_OUT_DIR       output folder                          (default: <real_demo>/eicu)
    EXTRACT_CHUNKSIZE  rows per read chunk                    (default: 1,000,000)

eICU convention: every *offset column is MINUTES relative to ICU admission, so
patientunitstayid IS the stay and offset/60 is the admit-relative hour directly
-- no hadm-style time-window join needed (unlike MIMIC labs).

Each distinct hospitalid becomes its own "hospital" for the cross-hospital
story (CLAUDE.md SS4.2 hospital #2).

Known limitation (documented, not hidden): GCS and FiO2 come only as a SINGLE
per-stay apacheApsVar snapshot (no hourly series), emitted at hour 0. They are
SOFA-labeling-only support variables -- config.PHYSIO_VARS (the ML feature set)
never includes them, so this affects labeling accuracy only, not the ablation.

Source: PhysioNet eICU-CRD (credentialed; the demo subset is ODbL). Real
patient data -- never paste row-level output into any LLM/chat context
(CLAUDE.md SS2.2); only aggregate counts/.describe() are safe.
"""
from __future__ import annotations

import os
from pathlib import Path

import numpy as np
import pandas as pd

from research import config as C
from research.data.extract_common import (
    bucket_hourly, clip_physio, is_antibiotic, write_canonical,
    read_chunks, hour_partial, combine_hour_partials, fio2_fraction, csv_columns,
)

RAW = C.DATA_DIR / os.environ.get("EICU_RAW_DIR", "eicu_full")
OUT = Path(os.environ["EICU_OUT_DIR"]) if os.environ.get("EICU_OUT_DIR") else (C.REAL_DEMO_DIR / "eicu")
CHUNK = int(os.environ.get("EXTRACT_CHUNKSIZE", "1000000"))
COLS = ["stay_id", "hour", "variable", "value", "n_meas"]

LAB_MAP = {
    "wbc": ["WBC x 1000"],
    "lactate": ["lactate"],
    "creatinine": ["creatinine"],            # excludes "urinary creatinine"
    "platelet": ["platelets x 1000"],
    "bilirubin": ["total bilirubin"],        # excludes "direct bilirubin"
}
LAB_KEEP_NAMES = set(sum(LAB_MAP.values(), []))


def _parse_age(age) -> float:
    if pd.isna(age):
        return np.nan
    s = str(age).strip()
    if s == "> 89":
        return 90.0
    try:
        return float(s)
    except ValueError:
        return np.nan


def _build_stays():
    path = RAW / "patient.csv.gz"
    # uniquepid links one patient's repeat unit stays; bq_export.py output from
    # before it was added to the query lacks it
    has_pid = "uniquepid" in csv_columns(path)
    p = pd.read_csv(path, usecols=["patientunitstayid", "gender", "age", "hospitalid",
                                   "unitdischargeoffset"] + (["uniquepid"] if has_pid else []))
    p["age"] = p["age"].apply(_parse_age)
    p["sex"] = p["gender"].map({"Male": "M", "Female": "F"})
    p["los_hours"] = (p["unitdischargeoffset"] / 60.0)
    p = p.dropna(subset=["age", "sex", "los_hours"]).copy()
    p = p[(p["age"] >= C.MIN_AGE) & (p["los_hours"] >= C.MIN_LOS_HOURS)].copy()
    p["los_hours"] = p["los_hours"].astype(int)
    p["stay_id"] = "EICU-" + p["patientunitstayid"].astype(str)
    p["hospital_id"] = "eICU-" + p["hospitalid"].astype(str)
    if has_pid:
        p["patient_id"] = "EICU-P" + p["uniquepid"].astype(str)
    else:
        print("[extract_eicu] patient.csv.gz has no uniquepid -- patient_id falls back to stay_id")
        p["patient_id"] = p["stay_id"]

    stays = pd.DataFrame({
        "stay_id": p["stay_id"],
        "patient_id": p["patient_id"],
        "dataset": C.EXTERNAL_DATASET,
        "hospital_id": p["hospital_id"],
        "age": p["age"].astype(int),
        "sex": p["sex"],
        "los_hours": p["los_hours"],
    }).drop_duplicates(subset="stay_id").reset_index(drop=True)

    key = p[["patientunitstayid", "stay_id"]].drop_duplicates("patientunitstayid").reset_index(drop=True)
    return stays, key


def _long(df, offset_col, value_col, key):
    d = df[["patientunitstayid", offset_col, value_col]].dropna()
    d = d.merge(key, on="patientunitstayid", how="inner")
    d["hour"] = d[offset_col] / 60.0
    d = d.rename(columns={value_col: "value"})
    return d[["stay_id", "hour", "value"]]


def _hourly_from_vitals(key: pd.DataFrame) -> pd.DataFrame:
    """Stream vitalPeriodic + vitalAperiodic (the biggest tables), keyed on the
    integer patientunitstayid, accumulating per-(stay,hour) partials. BP is
    coalesced across arterial (periodic) + non-invasive (aperiodic) sources."""
    id2stay = key.set_index("patientunitstayid")["stay_id"]
    cohort = set(key["patientunitstayid"])
    parts = {v: [] for v in ["heart_rate", "resp_rate", "spo2", "temperature", "sbp", "dbp", "map"]}

    vp_simple = {"heartrate": "heart_rate", "respiration": "resp_rate",
                 "sao2": "spo2", "temperature": "temperature"}
    vp_bp = {"systemicsystolic": "sbp", "systemicdiastolic": "dbp", "systemicmean": "map"}
    vp_cols = ["patientunitstayid", "observationoffset"] + list(vp_simple) + list(vp_bp)
    for ch in read_chunks(RAW / "vitalPeriodic.csv.gz", vp_cols, CHUNK):
        ch = ch[ch["patientunitstayid"].isin(cohort)]
        if ch.empty:
            continue
        ch = ch.copy()
        ch["hour"] = ch["observationoffset"] / 60.0
        for col, var in {**vp_simple, **vp_bp}.items():
            sub = ch[["patientunitstayid", "hour", col]].rename(columns={col: "value"})
            parts[var].append(hour_partial(sub, "patientunitstayid", "hour", "value"))

    va_bp = {"noninvasivesystolic": "sbp", "noninvasivediastolic": "dbp", "noninvasivemean": "map"}
    va_cols = ["patientunitstayid", "observationoffset"] + list(va_bp)
    for ch in read_chunks(RAW / "vitalAperiodic.csv.gz", va_cols, CHUNK):
        ch = ch[ch["patientunitstayid"].isin(cohort)]
        if ch.empty:
            continue
        ch = ch.copy()
        ch["hour"] = ch["observationoffset"] / 60.0
        for col, var in va_bp.items():
            sub = ch[["patientunitstayid", "hour", col]].rename(columns={col: "value"})
            parts[var].append(hour_partial(sub, "patientunitstayid", "hour", "value"))

    frames = []
    for var, plist in parts.items():
        b = combine_hour_partials(plist, stay_col="patientunitstayid")
        b = clip_physio(b, var)
        b["stay_id"] = b["patientunitstayid"].map(id2stay)
        b.insert(2, "variable", var)
        frames.append(b[COLS])
    return pd.concat(frames, ignore_index=True)


def _hourly_from_lab(key: pd.DataFrame) -> pd.DataFrame:
    """Stream lab.csv.gz keeping only our 5 lab names, then bucket per variable."""
    kept = []
    for ch in read_chunks(RAW / "lab.csv.gz",
                          ["patientunitstayid", "labresultoffset", "labname", "labresult"], CHUNK):
        ch = ch[ch["labname"].isin(LAB_KEEP_NAMES) & ch["labresult"].notna()]
        if len(ch):
            kept.append(ch)
    lab = (pd.concat(kept, ignore_index=True) if kept
           else pd.DataFrame(columns=["patientunitstayid", "labresultoffset", "labname", "labresult"]))

    frames = []
    for var, names in LAB_MAP.items():
        long = _long(lab[lab["labname"].isin(names)], "labresultoffset", "labresult", key)
        b = clip_physio(bucket_hourly(long), var)
        b.insert(2, "variable", var)
        frames.append(b[COLS])
    return pd.concat(frames, ignore_index=True)


def _hourly_from_apache_snapshot(key: pd.DataFrame) -> pd.DataFrame:
    """GCS + FiO2: single per-stay snapshot in apacheApsVar -> emitted at hour 0
    (documented limitation, see module docstring). Small table -> single read."""
    a = pd.read_csv(RAW / "apacheApsVar.csv.gz",
                     usecols=["patientunitstayid", "eyes", "motor", "verbal", "fio2"])
    a = a.merge(key, on="patientunitstayid", how="inner")

    gcs_valid = (a["eyes"] > 0) & (a["motor"] > 0) & (a["verbal"] > 0)
    gcs = a[gcs_valid].copy()
    gcs["value"] = gcs["eyes"] + gcs["motor"] + gcs["verbal"]
    gcs_out = pd.DataFrame({"stay_id": gcs["stay_id"], "hour": 0, "variable": "gcs",
                             "value": gcs["value"], "n_meas": 1})

    fio2 = a.assign(value=fio2_fraction(a["fio2"])).dropna(subset=["value"])
    fio2_out = pd.DataFrame({"stay_id": fio2["stay_id"], "hour": 0, "variable": "fio2",
                              "value": fio2["value"], "n_meas": 1})

    return pd.concat([gcs_out, fio2_out], ignore_index=True)


def _events(key: pd.DataFrame) -> pd.DataFrame:
    # cultures (microLab is small -> single read)
    micro = pd.read_csv(RAW / "microLab.csv.gz", usecols=["patientunitstayid", "culturetakenoffset"])
    micro = micro.merge(key, on="patientunitstayid", how="inner")
    micro["hour"] = (micro["culturetakenoffset"] / 60.0).clip(lower=0).astype(int)
    cult = micro.assign(event_type="culture")[["stay_id", "hour", "event_type"]]

    # antibiotics: stream medication, keep antibiotic orders only -- minus orders
    # flagged cancelled, which were never given. bq_export.py output from before
    # the column was added to its query lacks it.
    med_path = RAW / "medication.csv.gz"
    has_cancel = "drugordercancelled" in csv_columns(med_path)
    if not has_cancel:
        print("[extract_eicu] medication.csv.gz has no drugordercancelled -- cancelled orders kept")
    med_cols = ["patientunitstayid", "drugstartoffset", "drugname"] + (
        ["drugordercancelled"] if has_cancel else [])
    kept = []
    for ch in read_chunks(med_path, med_cols, CHUNK):
        keep = is_antibiotic(ch["drugname"]) & ch["drugstartoffset"].notna()
        if has_cancel:
            keep &= ch["drugordercancelled"].astype(str).str.strip().str.lower().ne("yes")
        ch = ch[keep]
        if len(ch):
            kept.append(ch)
    med = (pd.concat(kept, ignore_index=True) if kept
           else pd.DataFrame(columns=["patientunitstayid", "drugstartoffset", "drugname"]))
    med = med.merge(key, on="patientunitstayid", how="inner")
    if len(med):
        med["hour"] = (med["drugstartoffset"] / 60.0).clip(lower=0).astype(int)
        abx = med.assign(event_type="antibiotic")[["stay_id", "hour", "event_type"]]
    else:
        abx = pd.DataFrame(columns=["stay_id", "hour", "event_type"])

    return pd.concat([cult, abx], ignore_index=True).drop_duplicates()


def main():
    print(f"[extract_eicu] RAW={RAW}  chunksize={CHUNK}")
    print("[extract_eicu] building stays.csv ...")
    stays, key = _build_stays()
    print(f"[extract_eicu] {len(stays)} stays pass age>={C.MIN_AGE} & los>={C.MIN_LOS_HOURS}h filters "
          f"across {stays['hospital_id'].nunique()} hospitals")

    print("[extract_eicu] streaming vitalPeriodic/vitalAperiodic ...")
    h1 = _hourly_from_vitals(key)
    print("[extract_eicu] streaming lab.csv.gz (wbc/lactate/creatinine/platelet/bilirubin) ...")
    h2 = _hourly_from_lab(key)
    print("[extract_eicu] apacheApsVar snapshot (gcs/fio2) ...")
    h3 = _hourly_from_apache_snapshot(key)
    hourly = pd.concat([h1, h2, h3], ignore_index=True)
    hourly = hourly[hourly["stay_id"].isin(stays["stay_id"])].reset_index(drop=True)

    print("[extract_eicu] building suspected-infection events (microLab + medication) ...")
    events = _events(key)
    events = events[events["stay_id"].isin(stays["stay_id"])].reset_index(drop=True)

    write_canonical(OUT, stays, hourly, events)
    print(f"[extract_eicu] stays={len(stays)} hourly_rows={len(hourly)} events={len(events)} -> {OUT}")
    print(f"[extract_eicu] hourly variables present: {sorted(hourly['variable'].unique())}")


if __name__ == "__main__":
    main()
