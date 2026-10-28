"""
Extracts real (deidentified) MIMIC-IV into the canonical stays.csv / hourly.csv
/ events.csv schema that synthetic_generator.py produces (see its OUTPUT
CONTRACT docstring). Every downstream stage (labeling, features, train,
validate, SHAP) then runs UNMODIFIED against real data via
VERITAS_DATA_SOURCE=real_demo (config.py).

Works for BOTH the small demo subset AND the full credentialed MIMIC-IV: the
two high-volume tables (icu/chartevents, hosp/labevents ~ hundreds of millions
of rows, tens of GB) are read in CHUNKS and filtered to the ~20 itemids we keep
before anything is materialised whole, so peak memory stays bounded regardless
of dataset size. Streaming reproduces the whole-file result exactly (verified
on the demo with a deliberately tiny chunk size).

Configure via env vars (defaults target the full download):
    MIMIC_RAW_DIR      folder under research/data/ to read   (default: mimic_full)
    MIMIC_OUT_DIR      output folder                          (default: <real_demo>/mimic)
    EXTRACT_CHUNKSIZE  rows per read chunk                    (default: 1,000,000)

Source: PhysioNet MIMIC-IV (credentialed; the demo subset is ODbL). It is real
patient data. Never paste row-level output from this script into any LLM/chat
context (CLAUDE.md SS2.2) -- only aggregate counts/.describe() are safe.

itemid mappings were discovered empirically against MIMIC's own
icu/d_items.csv.gz + hosp/d_labitems.csv.gz lookup tables (pure dictionaries,
zero patient rows).
"""
from __future__ import annotations

import os
from pathlib import Path

import pandas as pd

from research import config as C
from research.data.extract_common import (
    bucket_hourly, clip_physio, attribute_to_stay, is_antibiotic, write_canonical,
    read_chunks, hour_partial, combine_hour_partials, fio2_fraction,
)

RAW = C.DATA_DIR / os.environ.get("MIMIC_RAW_DIR", "mimic_full")
OUT = Path(os.environ["MIMIC_OUT_DIR"]) if os.environ.get("MIMIC_OUT_DIR") else (C.REAL_DEMO_DIR / "mimic")
CHUNK = int(os.environ.get("EXTRACT_CHUNKSIZE", "1000000"))
ID_PREFIX = "MIMIC-"
COLS = ["stay_id", "hour", "variable", "value", "n_meas"]

# chartevents itemid groups -> canonical variable name (coalesced: whichever
# source was actually charted for that patient/hour wins).
VITAL_ITEMS = {
    "heart_rate": [220045],
    "resp_rate": [220210, 224690],              # spontaneous + total measured rate
    "sbp": [220179, 220050, 225309],             # NBP / Arterial / ART systolic
    "dbp": [220180, 220051, 225310],             # NBP / Arterial / ART diastolic
    "map": [220052, 220181],                     # Arterial mean / NBP mean
    "spo2": [220277],                            # "O2 saturation pulseoxymetry"
}
GCS_ITEMS = {"eye": [220739], "verbal": [223900], "motor": [223901]}
FIO2_ITEM = [223835]      # "Inspired O2 Fraction" -- mostly 0-100 (%), some 0-1; see fio2_fraction()
TEMP_C_ITEM = [223762]
TEMP_F_ITEM = [223761]

LAB_ITEMS = {
    "wbc": [51301, 51300, 51755, 51756],
    "lactate": [50813, 52442, 53154],
    "creatinine": [50912, 52546],
    "platelet": [51265, 51704],
    "bilirubin": [50885, 53089],
}

CHART_KEEP_IDS = sorted(set(sum(VITAL_ITEMS.values(), [])) | set(sum(GCS_ITEMS.values(), []))
                        | set(FIO2_ITEM) | set(TEMP_C_ITEM) | set(TEMP_F_ITEM))
LAB_KEEP_IDS = sorted(set(sum(LAB_ITEMS.values(), [])))


def _build_stays_and_key():
    """stays.csv (string stay_id 'MIMIC-<id>') + a key table that carries the
    INTEGER stay_id for the high-volume joins (cheaper than a string key over
    tens of millions of rows -- we prefix 'MIMIC-' only on the small outputs)."""
    icu = pd.read_csv(RAW / "icu/icustays.csv.gz",
                       usecols=["subject_id", "hadm_id", "stay_id", "intime", "outtime"],
                       parse_dates=["intime", "outtime"])
    pts = pd.read_csv(RAW / "hosp/patients.csv.gz",
                       usecols=["subject_id", "gender", "anchor_age", "anchor_year"])
    adm = pd.read_csv(RAW / "hosp/admissions.csv.gz",
                       usecols=["subject_id", "hadm_id", "admittime"], parse_dates=["admittime"])

    df = icu.merge(pts, on="subject_id", how="left").merge(adm, on=["subject_id", "hadm_id"], how="left")
    # Full-scale data has a handful of rows with a missing intime/outtime/anchor_year/admittime
    # (unmatched merge or a malformed timestamp) -- the small demo cohort never has these, so this
    # was never exercised until now. Drop them before computing los_hours/age (can't compute either
    # without a real timestamp), rather than let a stray NaN blow up the int cast for everyone.
    before = len(df)
    df = df.dropna(subset=["intime", "outtime", "admittime", "anchor_year", "anchor_age"]).copy()
    dropped = before - len(df)
    if dropped:
        print(f"[extract_mimic] dropped {dropped} icustays rows with missing timestamps/demographics")

    df["age"] = df["anchor_age"] + (df["admittime"].dt.year - df["anchor_year"])
    df["los_hours"] = ((df["outtime"] - df["intime"]).dt.total_seconds() / 3600).astype(int)
    df = df[(df["age"] >= C.MIN_AGE) & (df["los_hours"] >= C.MIN_LOS_HOURS)].copy()

    stays = pd.DataFrame({
        "stay_id": ID_PREFIX + df["stay_id"].astype(str),
        # a patient can have several ICU stays -- train/test split on this, not stay_id
        "patient_id": ID_PREFIX + "P" + df["subject_id"].astype(str),
        "dataset": C.INTERNAL_DATASET,
        "hospital_id": "MIMIC-BIDMC",
        "age": df["age"].astype(int),
        "sex": df["gender"],
        "los_hours": df["los_hours"],
    }).reset_index(drop=True)

    # key keeps the integer stay_id (for chartevents) + subject/hadm (for labs)
    key = df[["subject_id", "hadm_id", "stay_id", "intime", "outtime"]].reset_index(drop=True)
    return stays, key


def _hourly_from_chartevents(key: pd.DataFrame) -> pd.DataFrame:
    """Stream icu/chartevents in chunks, keeping only our ~18 itemids, and
    accumulate per-(stay,hour) partials for each target variable."""
    intime_map = key.set_index("stay_id")["intime"]
    cohort = set(key["stay_id"])

    vital_parts = {v: [] for v in VITAL_ITEMS}
    temp_parts, fio2_parts = [], []
    gcs_parts = {name: [] for name in GCS_ITEMS}

    for ch in read_chunks(RAW / "icu/chartevents.csv.gz",
                          ["stay_id", "charttime", "itemid", "valuenum"], CHUNK,
                          parse_dates=["charttime"]):
        ch = ch[ch["itemid"].isin(CHART_KEEP_IDS) & ch["valuenum"].notna()
                & ch["stay_id"].isin(cohort)]
        if ch.empty:
            continue
        ch = ch.copy()
        ch["hour"] = (ch["charttime"] - ch["stay_id"].map(intime_map)).dt.total_seconds() / 3600.0

        for var, ids in VITAL_ITEMS.items():
            sub = ch[ch["itemid"].isin(ids)].rename(columns={"valuenum": "value"})
            vital_parts[var].append(hour_partial(sub, "stay_id", "hour", "value"))

        tc = ch[ch["itemid"].isin(TEMP_C_ITEM)].rename(columns={"valuenum": "value"})
        tf = ch[ch["itemid"].isin(TEMP_F_ITEM)].copy()
        tf["value"] = (tf["valuenum"] - 32) * 5.0 / 9.0
        temp = pd.concat([tc[["stay_id", "hour", "value"]], tf[["stay_id", "hour", "value"]]])
        temp_parts.append(hour_partial(temp, "stay_id", "hour", "value"))

        # unit-normalise each reading BEFORE bucketing, so "last of the hour" is
        # always a valid fraction (unusable readings become NaN and drop out)
        fio2 = ch[ch["itemid"].isin(FIO2_ITEM)].rename(columns={"valuenum": "value"})
        fio2 = fio2.assign(value=fio2_fraction(fio2["value"]))
        fio2_parts.append(hour_partial(fio2[["stay_id", "hour", "value"]], "stay_id", "hour", "value"))

        for name, ids in GCS_ITEMS.items():
            sub = ch[ch["itemid"].isin(ids)].rename(columns={"valuenum": "value"})
            gcs_parts[name].append(hour_partial(sub[["stay_id", "hour", "value"]], "stay_id", "hour", "value"))

    frames = []
    for var in VITAL_ITEMS:
        b = clip_physio(combine_hour_partials(vital_parts[var]), var)
        b.insert(2, "variable", var)
        frames.append(b[COLS])

    b = clip_physio(combine_hour_partials(temp_parts), "temperature")
    b.insert(2, "variable", "temperature")
    frames.append(b[COLS])

    b = combine_hour_partials(fio2_parts)            # already a fraction (fio2_fraction)
    b.insert(2, "variable", "fio2")
    frames.append(b[COLS])

    # GCS: sum eye+verbal+motor per bucketed hour (forward-filled within stay so a
    # single assessment yields a total wherever any component was measured)
    combined = {name: combine_hour_partials(gcs_parts[name]) for name in GCS_ITEMS}
    gcs_df = pd.concat({n: c.set_index(["stay_id", "hour"])["value"] for n, c in combined.items()}, axis=1)
    if len(gcs_df):
        n_meas = pd.concat({n: c.set_index(["stay_id", "hour"])["n_meas"] for n, c in combined.items()},
                           axis=1).sum(axis=1, min_count=1)
        gcs_ff = gcs_df.groupby(level="stay_id").ffill()
        total = gcs_ff.sum(axis=1, min_count=1)
        measured_any = gcs_df.notna().any(axis=1)
        gcs_out = total[measured_any].rename("value").reset_index()
        gcs_out["n_meas"] = n_meas.reindex(gcs_out.set_index(["stay_id", "hour"]).index).values
        gcs_out.insert(2, "variable", "gcs")
        frames.append(gcs_out[COLS])

    return pd.concat(frames, ignore_index=True)


def _hourly_from_labevents(key: pd.DataFrame) -> pd.DataFrame:
    """Stream hosp/labevents, keep our 5 lab itemid groups, attribute each to
    the ICU stay in progress (hadm can span >1 stay), accumulate partials."""
    lab_parts = {v: [] for v in LAB_ITEMS}
    for ch in read_chunks(RAW / "hosp/labevents.csv.gz",
                          ["subject_id", "hadm_id", "charttime", "itemid", "valuenum"], CHUNK,
                          parse_dates=["charttime"]):
        ch = ch[ch["itemid"].isin(LAB_KEEP_IDS) & ch["valuenum"].notna() & ch["hadm_id"].notna()]
        if ch.empty:
            continue
        ch = ch.copy()
        ch["hadm_id"] = ch["hadm_id"].astype(int)
        att = attribute_to_stay(ch, key, "charttime")
        if att.empty:
            continue
        for var, ids in LAB_ITEMS.items():
            sub = att[att["itemid"].isin(ids)].rename(columns={"valuenum": "value"})
            lab_parts[var].append(hour_partial(sub[["stay_id", "hour", "value"]], "stay_id", "hour", "value"))

    frames = []
    for var in LAB_ITEMS:
        b = clip_physio(combine_hour_partials(lab_parts[var]), var)
        b.insert(2, "variable", var)
        frames.append(b[COLS])
    return pd.concat(frames, ignore_index=True)


def _events(key: pd.DataFrame) -> pd.DataFrame:
    # cultures (microbiologyevents is comparatively small -> single read)
    micro = pd.read_csv(RAW / "hosp/microbiologyevents.csv.gz",
                         usecols=["subject_id", "hadm_id", "charttime", "chartdate"],
                         parse_dates=["charttime", "chartdate"])
    micro["charttime"] = micro["charttime"].fillna(micro["chartdate"])
    micro = micro.dropna(subset=["hadm_id"]).copy()
    micro["hadm_id"] = micro["hadm_id"].astype(int)
    cult = attribute_to_stay(micro, key, "charttime").assign(event_type="culture")[["stay_id", "hour", "event_type"]]

    # antibiotics: stream prescriptions, keep antibiotic orders only
    abx_parts = []
    for ch in read_chunks(RAW / "hosp/prescriptions.csv.gz",
                          ["subject_id", "hadm_id", "starttime", "drug"], CHUNK,
                          parse_dates=["starttime"]):
        ch = ch[is_antibiotic(ch["drug"]) & ch["starttime"].notna() & ch["hadm_id"].notna()]
        if ch.empty:
            continue
        ch = ch.copy()
        ch["hadm_id"] = ch["hadm_id"].astype(int)
        a = attribute_to_stay(ch, key, "starttime")
        if len(a):
            abx_parts.append(a[["stay_id", "hour"]])
    abx = (pd.concat(abx_parts, ignore_index=True) if abx_parts
           else pd.DataFrame(columns=["stay_id", "hour"]))
    abx = abx.assign(event_type="antibiotic")

    ev = pd.concat([cult, abx], ignore_index=True)
    ev["hour"] = ev["hour"].astype(int)
    return ev.drop_duplicates()


def main():
    print(f"[extract_mimic] RAW={RAW}  chunksize={CHUNK}")
    print("[extract_mimic] building stays.csv ...")
    stays, key = _build_stays_and_key()
    print(f"[extract_mimic] {len(stays)} stays pass age>={C.MIN_AGE} & los>={C.MIN_LOS_HOURS}h filters")

    print("[extract_mimic] streaming chartevents (vitals/gcs/fio2/temp) ...")
    h1 = _hourly_from_chartevents(key)
    print("[extract_mimic] streaming labevents (wbc/lactate/creatinine/platelet/bilirubin) ...")
    h2 = _hourly_from_labevents(key)
    hourly = pd.concat([h1, h2], ignore_index=True)
    hourly["stay_id"] = ID_PREFIX + hourly["stay_id"].astype(str)   # int -> canonical string id
    hourly = hourly[hourly["stay_id"].isin(stays["stay_id"])].reset_index(drop=True)

    print("[extract_mimic] building suspected-infection events (micro cultures + antibiotics) ...")
    events = _events(key)
    events["stay_id"] = ID_PREFIX + events["stay_id"].astype(str)
    events = events[events["stay_id"].isin(stays["stay_id"])].reset_index(drop=True)

    write_canonical(OUT, stays, hourly, events)
    print(f"[extract_mimic] stays={len(stays)} hourly_rows={len(hourly)} events={len(events)} -> {OUT}")
    print(f"[extract_mimic] hourly variables present: {sorted(hourly['variable'].unique())}")


if __name__ == "__main__":
    main()
