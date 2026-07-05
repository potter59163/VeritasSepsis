"""
Extracts the real (deidentified) MIMIC-IV Clinical Database Demo v2.2 into the
same canonical stays.csv / hourly.csv / events.csv schema that
synthetic_generator.py produces (see its OUTPUT CONTRACT docstring). Every
downstream stage (labeling, features, train, validate, SHAP) then runs
UNMODIFIED against real data via VERITAS_DATA_SOURCE=real_demo (config.py).

Source: PhysioNet "MIMIC-IV Clinical Database Demo" v2.2, ODbL v1.0 license,
no credentialing required for this demo subset -- but it is still real
patient data. Never paste row-level output from this script into any LLM/chat
context (CLAUDE.md SS2.2). Only aggregate counts/.describe() are safe to print
while developing/debugging this script.

itemid mappings below were discovered empirically against this demo's own
icu/d_items.csv.gz + hosp/d_labitems.csv.gz lookup tables (pure dictionaries,
zero patient rows) -- see the extraction plan for the discovery notes.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from research import config as C
from research.data.extract_common import (
    bucket_hourly, clip_physio, attribute_to_stay, is_antibiotic, write_canonical,
)

RAW = C.DATA_DIR / "mimic_demo"
OUT = C.REAL_DEMO_DIR / "mimic"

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
FIO2_ITEM = [223835]      # "Inspired O2 Fraction" -- charted as 0-100 (%), needs /100
TEMP_C_ITEM = [223762]
TEMP_F_ITEM = [223761]

LAB_ITEMS = {
    "wbc": [51301, 51300, 51755, 51756],
    "lactate": [50813, 52442, 53154],
    "creatinine": [50912, 52546],
    "platelet": [51265, 51704],
    "bilirubin": [50885, 53089],
}


def _build_stays_and_key():
    icu = pd.read_csv(RAW / "icu/icustays.csv.gz",
                       usecols=["subject_id", "hadm_id", "stay_id", "intime", "outtime"],
                       parse_dates=["intime", "outtime"])
    pts = pd.read_csv(RAW / "hosp/patients.csv.gz",
                       usecols=["subject_id", "gender", "anchor_age", "anchor_year"])
    adm = pd.read_csv(RAW / "hosp/admissions.csv.gz",
                       usecols=["subject_id", "hadm_id", "admittime"], parse_dates=["admittime"])

    df = icu.merge(pts, on="subject_id", how="left").merge(adm, on=["subject_id", "hadm_id"], how="left")
    df["age"] = df["anchor_age"] + (df["admittime"].dt.year - df["anchor_year"])
    df["los_hours"] = ((df["outtime"] - df["intime"]).dt.total_seconds() / 3600).astype(int)
    df = df[(df["age"] >= C.MIN_AGE) & (df["los_hours"] >= C.MIN_LOS_HOURS)].copy()
    df["stay_id_str"] = "MIMIC-" + df["stay_id"].astype(str)

    stays = pd.DataFrame({
        "stay_id": df["stay_id_str"],
        "dataset": C.INTERNAL_DATASET,
        "hospital_id": "MIMIC-BIDMC",
        "age": df["age"].astype(int),
        "sex": df["gender"],
        "los_hours": df["los_hours"],
    }).reset_index(drop=True)

    key = df[["subject_id", "hadm_id", "stay_id_str", "intime", "outtime"]].rename(
        columns={"stay_id_str": "stay_id"}).reset_index(drop=True)
    return stays, key


def _hourly_from_chartevents(key: pd.DataFrame) -> pd.DataFrame:
    keep_ids = sorted(set(sum(VITAL_ITEMS.values(), [])) | set(sum(GCS_ITEMS.values(), []))
                       | set(FIO2_ITEM) | set(TEMP_C_ITEM) | set(TEMP_F_ITEM))
    ce = pd.read_csv(RAW / "icu/chartevents.csv.gz",
                      usecols=["stay_id", "charttime", "itemid", "valuenum"],
                      parse_dates=["charttime"])
    ce = ce[ce["itemid"].isin(keep_ids) & ce["valuenum"].notna()].copy()
    ce["stay_id"] = "MIMIC-" + ce["stay_id"].astype(str)
    ce = ce.merge(key[["stay_id", "intime"]], on="stay_id", how="inner")
    ce["hour"] = (ce["charttime"] - ce["intime"]).dt.total_seconds() / 3600.0

    frames = []

    for var, ids in VITAL_ITEMS.items():
        sub = ce[ce["itemid"].isin(ids)].rename(columns={"valuenum": "value"})
        b = clip_physio(bucket_hourly(sub), var)
        b.insert(2, "variable", var)
        frames.append(b[["stay_id", "hour", "variable", "value", "n_meas"]])

    # temperature: Celsius as-is, Fahrenheit converted, then combined + clipped
    tc = ce[ce["itemid"].isin(TEMP_C_ITEM)].rename(columns={"valuenum": "value"})
    tf = ce[ce["itemid"].isin(TEMP_F_ITEM)].copy()
    tf["value"] = (tf["valuenum"] - 32) * 5.0 / 9.0
    temp = pd.concat([tc[["stay_id", "hour", "value"]], tf[["stay_id", "hour", "value"]]])
    b = clip_physio(bucket_hourly(temp), "temperature")
    b.insert(2, "variable", "temperature")
    frames.append(b[["stay_id", "hour", "variable", "value", "n_meas"]])

    # FiO2: charted as percentage (0-100) in this demo -> convert to fraction
    fio2 = ce[ce["itemid"].isin(FIO2_ITEM)].rename(columns={"valuenum": "value"}).copy()
    fio2["value"] = (fio2["value"] / 100.0).clip(0.21, 1.0)
    b = bucket_hourly(fio2)
    b.insert(2, "variable", "fio2")
    frames.append(b[["stay_id", "hour", "variable", "value", "n_meas"]])

    # GCS: sum eye+verbal+motor components measured in the same hour bucket
    comp = {}
    for name, ids in GCS_ITEMS.items():
        sub = ce[ce["itemid"].isin(ids)].rename(columns={"valuenum": "value"})
        comp[name] = bucket_hourly(sub).set_index(["stay_id", "hour"])["value"]
    gcs_df = pd.concat(comp, axis=1)
    n_meas = pd.concat(
        {name: bucket_hourly(ce[ce["itemid"].isin(ids)].rename(columns={"valuenum": "value"}))
         .set_index(["stay_id", "hour"])["n_meas"] for name, ids in GCS_ITEMS.items()}, axis=1
    ).sum(axis=1, min_count=1)
    # forward-fill each component within its stay so a GCS charted at a single
    # assessment time still yields a total wherever any component was measured
    gcs_ff = gcs_df.groupby(level="stay_id").ffill()
    total = gcs_ff.sum(axis=1, min_count=1)
    measured_any = gcs_df.notna().any(axis=1)
    gcs_out = total[measured_any].rename("value").reset_index()
    gcs_out["n_meas"] = n_meas.reindex(gcs_out.set_index(["stay_id", "hour"]).index).values
    gcs_out.insert(2, "variable", "gcs")
    frames.append(gcs_out[["stay_id", "hour", "variable", "value", "n_meas"]])

    return pd.concat(frames, ignore_index=True)


def _hourly_from_labevents(key: pd.DataFrame) -> pd.DataFrame:
    keep_ids = sorted(set(sum(LAB_ITEMS.values(), [])))
    le = pd.read_csv(RAW / "hosp/labevents.csv.gz",
                      usecols=["subject_id", "hadm_id", "charttime", "itemid", "valuenum"],
                      parse_dates=["charttime"])
    le = le[le["itemid"].isin(keep_ids) & le["valuenum"].notna() & le["hadm_id"].notna()].copy()
    le["hadm_id"] = le["hadm_id"].astype(int)
    attributed = attribute_to_stay(le, key, "charttime")

    frames = []
    for var, ids in LAB_ITEMS.items():
        sub = attributed[attributed["itemid"].isin(ids)].rename(columns={"valuenum": "value"})
        b = clip_physio(bucket_hourly(sub), var)
        b.insert(2, "variable", var)
        frames.append(b[["stay_id", "hour", "variable", "value", "n_meas"]])
    return pd.concat(frames, ignore_index=True)


def _events(key: pd.DataFrame) -> pd.DataFrame:
    micro = pd.read_csv(RAW / "hosp/microbiologyevents.csv.gz",
                         usecols=["subject_id", "hadm_id", "charttime", "chartdate"],
                         parse_dates=["charttime", "chartdate"])
    micro["charttime"] = micro["charttime"].fillna(micro["chartdate"])
    micro = micro.dropna(subset=["hadm_id"]).copy()
    micro["hadm_id"] = micro["hadm_id"].astype(int)
    cult = attribute_to_stay(micro, key, "charttime")
    cult = cult.assign(event_type="culture")[["stay_id", "hour", "event_type"]]
    cult["hour"] = cult["hour"].astype(int)

    rx = pd.read_csv(RAW / "hosp/prescriptions.csv.gz",
                      usecols=["subject_id", "hadm_id", "starttime", "drug"],
                      parse_dates=["starttime"])
    rx = rx[is_antibiotic(rx["drug"]) & rx["starttime"].notna() & rx["hadm_id"].notna()].copy()
    rx["hadm_id"] = rx["hadm_id"].astype(int)
    abx = attribute_to_stay(rx, key, "starttime")
    abx = abx.assign(event_type="antibiotic")[["stay_id", "hour", "event_type"]]
    abx["hour"] = abx["hour"].astype(int)

    return pd.concat([cult, abx], ignore_index=True).drop_duplicates()


def main():
    print("[extract_mimic] building stays.csv ...")
    stays, key = _build_stays_and_key()
    print(f"[extract_mimic] {len(stays)} stays pass age>={C.MIN_AGE} & los>={C.MIN_LOS_HOURS}h filters")

    print("[extract_mimic] bucketing chartevents (vitals/gcs/fio2/temp) ...")
    h1 = _hourly_from_chartevents(key)
    print("[extract_mimic] bucketing labevents (wbc/lactate/creatinine/platelet/bilirubin) ...")
    h2 = _hourly_from_labevents(key)
    hourly = pd.concat([h1, h2], ignore_index=True)
    hourly = hourly[hourly["stay_id"].isin(stays["stay_id"])].reset_index(drop=True)

    print("[extract_mimic] building suspected-infection events (micro cultures + antibiotics) ...")
    events = _events(key)
    events = events[events["stay_id"].isin(stays["stay_id"])].reset_index(drop=True)

    write_canonical(OUT, stays, hourly, events)
    print(f"[extract_mimic] stays={len(stays)} hourly_rows={len(hourly)} events={len(events)} -> {OUT}")
    print(f"[extract_mimic] hourly variables present: {sorted(hourly['variable'].unique())}")


if __name__ == "__main__":
    main()
