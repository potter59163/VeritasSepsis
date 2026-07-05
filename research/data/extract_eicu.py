"""
Extracts the real (deidentified) eICU Collaborative Research Database Demo
v2.0.1 into the same canonical stays.csv / hourly.csv / events.csv schema that
synthetic_generator.py produces. Every downstream stage (labeling, features,
train, validate, SHAP) then runs UNMODIFIED against real data via
VERITAS_DATA_SOURCE=real_demo (config.py).

Source: PhysioNet "eICU Collaborative Research Database Demo" v2.0.1, ODbL
v1.0 license, no credentialing required for this demo subset -- but it is
still real patient data. Never paste row-level output from this script into
any LLM/chat context (CLAUDE.md SS2.2). Only aggregate counts/.describe() are
safe to print while developing/debugging this script.

eICU convention: all *offset columns are MINUTES relative to ICU (unit)
admission, so patientunitstayid IS the stay and offset/60 is admit-relative
hour directly -- no hadm-style time-window join needed (unlike MIMIC labs).

Each distinct hospitalid is treated as its own simulated "hospital" for the
cross-hospital story, matching the many-small-hospitals pattern
synthetic_generator.py already uses for eICU (CLAUDE.md SS4.2 hospital #2).

Known limitation (documented, not hidden): GCS and FiO2 are only available in
apacheApsVar as a SINGLE per-stay snapshot (no repeated hourly measurement),
so both are emitted as one hour-0 reading per stay rather than a true hourly
series. They are SOFA-labeling-only support variables -- config.PHYSIO_VARS
(the ML feature set) never includes them, so this only affects labeling
accuracy, not the physiological-vs-observation-process ablation itself.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from research import config as C
from research.data.extract_common import bucket_hourly, clip_physio, is_antibiotic, write_canonical

RAW = C.DATA_DIR / "eicu_demo"
OUT = C.REAL_DEMO_DIR / "eicu"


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
    p = pd.read_csv(RAW / "patient.csv.gz",
                     usecols=["patientunitstayid", "gender", "age", "hospitalid", "unitdischargeoffset"])
    p["age"] = p["age"].apply(_parse_age)
    p["sex"] = p["gender"].map({"Male": "M", "Female": "F"})
    p["los_hours"] = (p["unitdischargeoffset"] / 60.0)
    p = p.dropna(subset=["age", "sex", "los_hours"]).copy()
    p = p[(p["age"] >= C.MIN_AGE) & (p["los_hours"] >= C.MIN_LOS_HOURS)].copy()
    p["los_hours"] = p["los_hours"].astype(int)
    p["stay_id"] = "EICU-" + p["patientunitstayid"].astype(str)
    p["hospital_id"] = "eICU-" + p["hospitalid"].astype(str)

    stays = pd.DataFrame({
        "stay_id": p["stay_id"],
        "dataset": C.EXTERNAL_DATASET,
        "hospital_id": p["hospital_id"],
        "age": p["age"].astype(int),
        "sex": p["sex"],
        "los_hours": p["los_hours"],
    }).drop_duplicates(subset="stay_id").reset_index(drop=True)

    key = p[["patientunitstayid", "stay_id"]].reset_index(drop=True)
    return stays, key


def _long(df, offset_col, value_col, key, out_name=None):
    d = df[["patientunitstayid", offset_col, value_col]].dropna()
    d = d.merge(key, on="patientunitstayid", how="inner")
    d["hour"] = d[offset_col] / 60.0
    d = d.rename(columns={value_col: "value"})
    return d[["stay_id", "hour", "value"]]


def _hourly_from_vitals(key: pd.DataFrame) -> pd.DataFrame:
    vp = pd.read_csv(RAW / "vitalPeriodic.csv.gz",
                      usecols=["patientunitstayid", "observationoffset", "temperature", "sao2",
                                "heartrate", "respiration", "systemicsystolic", "systemicdiastolic",
                                "systemicmean"])
    va = pd.read_csv(RAW / "vitalAperiodic.csv.gz",
                      usecols=["patientunitstayid", "observationoffset", "noninvasivesystolic",
                                "noninvasivediastolic", "noninvasivemean"])

    frames = []
    simple_map = {"heartrate": "heart_rate", "respiration": "resp_rate",
                  "sao2": "spo2", "temperature": "temperature"}
    for col, var in simple_map.items():
        long = _long(vp, "observationoffset", col, key)
        b = clip_physio(bucket_hourly(long), var)
        b.insert(2, "variable", var)
        frames.append(b[["stay_id", "hour", "variable", "value", "n_meas"]])

    # sbp/dbp/map: coalesce arterial (systemic*, periodic) + non-invasive (aperiodic)
    bp_sources = [
        ("systemicsystolic", vp, "sbp"), ("noninvasivesystolic", va, "sbp"),
        ("systemicdiastolic", vp, "dbp"), ("noninvasivediastolic", va, "dbp"),
        ("systemicmean", vp, "map"), ("noninvasivemean", va, "map"),
    ]
    by_var = {}
    for col, table, var in bp_sources:
        by_var.setdefault(var, []).append(_long(table, "observationoffset", col, key))
    for var, longs in by_var.items():
        combined = pd.concat(longs, ignore_index=True)
        b = clip_physio(bucket_hourly(combined), var)
        b.insert(2, "variable", var)
        frames.append(b[["stay_id", "hour", "variable", "value", "n_meas"]])

    return pd.concat(frames, ignore_index=True)


def _hourly_from_lab(key: pd.DataFrame) -> pd.DataFrame:
    lab = pd.read_csv(RAW / "lab.csv.gz",
                       usecols=["patientunitstayid", "labresultoffset", "labname", "labresult"])
    lab = lab.dropna(subset=["labresult"])
    lab_map = {
        "wbc": ["WBC x 1000"],
        "lactate": ["lactate"],
        "creatinine": ["creatinine"],           # excludes "urinary creatinine"
        "platelet": ["platelets x 1000"],
        "bilirubin": ["total bilirubin"],       # excludes "direct bilirubin"
    }
    frames = []
    for var, names in lab_map.items():
        sub = lab[lab["labname"].isin(names)]
        long = _long(sub, "labresultoffset", "labresult", key)
        b = clip_physio(bucket_hourly(long), var)
        b.insert(2, "variable", var)
        frames.append(b[["stay_id", "hour", "variable", "value", "n_meas"]])
    return pd.concat(frames, ignore_index=True)


def _hourly_from_apache_snapshot(key: pd.DataFrame) -> pd.DataFrame:
    """GCS + FiO2: single per-stay snapshot in apacheApsVar -> emitted at hour 0
    (documented limitation, see module docstring)."""
    a = pd.read_csv(RAW / "apacheApsVar.csv.gz",
                     usecols=["patientunitstayid", "eyes", "motor", "verbal", "fio2"])
    a = a.merge(key, on="patientunitstayid", how="inner")

    gcs_valid = (a["eyes"] > 0) & (a["motor"] > 0) & (a["verbal"] > 0)
    gcs = a[gcs_valid].copy()
    gcs["value"] = gcs["eyes"] + gcs["motor"] + gcs["verbal"]
    gcs_out = pd.DataFrame({"stay_id": gcs["stay_id"], "hour": 0, "variable": "gcs",
                             "value": gcs["value"], "n_meas": 1})

    fio2 = a[a["fio2"] > 0].copy()
    fio2["value"] = (fio2["fio2"] / 100.0).clip(0.21, 1.0)
    fio2_out = pd.DataFrame({"stay_id": fio2["stay_id"], "hour": 0, "variable": "fio2",
                              "value": fio2["value"], "n_meas": 1})

    return pd.concat([gcs_out, fio2_out], ignore_index=True)


def _events(key: pd.DataFrame) -> pd.DataFrame:
    micro = pd.read_csv(RAW / "microLab.csv.gz", usecols=["patientunitstayid", "culturetakenoffset"])
    micro = micro.merge(key, on="patientunitstayid", how="inner")
    micro["hour"] = (micro["culturetakenoffset"] / 60.0).clip(lower=0).astype(int)
    cult = micro.assign(event_type="culture")[["stay_id", "hour", "event_type"]]

    med = pd.read_csv(RAW / "medication.csv.gz",
                       usecols=["patientunitstayid", "drugstartoffset", "drugname"])
    med = med[is_antibiotic(med["drugname"]) & med["drugstartoffset"].notna()]
    med = med.merge(key, on="patientunitstayid", how="inner")
    med["hour"] = (med["drugstartoffset"] / 60.0).clip(lower=0).astype(int)
    abx = med.assign(event_type="antibiotic")[["stay_id", "hour", "event_type"]]

    return pd.concat([cult, abx], ignore_index=True).drop_duplicates()


def main():
    print("[extract_eicu] building stays.csv ...")
    stays, key = _build_stays()
    print(f"[extract_eicu] {len(stays)} stays pass age>={C.MIN_AGE} & los>={C.MIN_LOS_HOURS}h filters "
          f"across {stays['hospital_id'].nunique()} hospitals")

    print("[extract_eicu] bucketing vitalPeriodic/vitalAperiodic ...")
    h1 = _hourly_from_vitals(key)
    print("[extract_eicu] bucketing lab.csv.gz (wbc/lactate/creatinine/platelet/bilirubin) ...")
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
