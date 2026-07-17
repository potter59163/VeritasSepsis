"""
One-off diagnostic: is eICU's ~1.6% culture-event coverage a genuine limit of
the raw microLab.csv.gz file, or a bug in extract_eicu.py's merge? Prints only
row counts / unique-ID counts / dtype info -- never a row-level value.

Run yourself (touches real data): python -m research.data.check_microlab_coverage
"""
from __future__ import annotations

import os
import pandas as pd

from research import config as C

RAW = C.DATA_DIR / os.environ.get("EICU_RAW_DIR", "eicu_full")


def run():
    micro = pd.read_csv(RAW / "microLab.csv.gz")
    print(f"microLab.csv.gz: {len(micro)} rows, columns={list(micro.columns)}")
    print(f"  dtype of patientunitstayid: {micro['patientunitstayid'].dtype}")
    print(f"  unique patientunitstayid in microLab: {micro['patientunitstayid'].nunique()}")

    patient = pd.read_csv(RAW / "patient.csv.gz", usecols=["patientunitstayid"])
    print(f"\npatient.csv.gz: {len(patient)} rows, "
          f"unique patientunitstayid: {patient['patientunitstayid'].nunique()}")
    print(f"  dtype of patientunitstayid: {patient['patientunitstayid'].dtype}")

    overlap = micro["patientunitstayid"].isin(set(patient["patientunitstayid"])).mean()
    print(f"\nfraction of microLab rows whose patientunitstayid matches a "
          f"patient.csv.gz stay: {overlap:.1%}")

    stays = pd.read_csv(C.REAL_DEMO_DIR / "eicu" / "stays.csv", usecols=["stay_id"])
    print(f"\nfiltered stays.csv (after age/LOS filters): {len(stays)} stays")
    print(f"  raw microLab-covered stays as fraction of RAW patient.csv.gz: "
          f"{micro['patientunitstayid'].nunique() / patient['patientunitstayid'].nunique():.2%}")


if __name__ == "__main__":
    run()
