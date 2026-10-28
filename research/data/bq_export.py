"""
Exports the specific rows/columns our pipeline needs from MIMIC-IV v3.1 and
eICU-CRD v2.0 on BigQuery (physionet-data project), filtering server-side
(itemid / labname / drug-name keyword) so we pull back a small fraction of
each table instead of downloading multi-GB raw dumps.

Writes gzipped CSVs into research/data/mimic_full/{hosp,icu}/ and
research/data/eicu_full/ using the EXACT column names and file layout that
extract_mimic.py / extract_eicu.py already expect -- so once this script has
run, the existing 3-command flow (extract_mimic -> extract_eicu ->
run_real_pipeline) works completely unmodified.

Run this YOURSELF locally (not via an AI agent) -- it authenticates with your
own Google account (browser OAuth popup on first run) and the query results
are real, deidentified-but-restricted patient data under the PhysioNet DUA.

Usage:
    python -m research.data.bq_export --project YOUR_GCP_PROJECT_ID
"""
from __future__ import annotations

import argparse
import gzip
from pathlib import Path

import pandas_gbq

from research import config as C
from research.data.extract_common import ANTIBIOTIC_KEYWORDS
from research.data.extract_mimic import (
    VITAL_ITEMS, GCS_ITEMS, FIO2_ITEM, TEMP_C_ITEM, TEMP_F_ITEM, LAB_ITEMS,
)
from research.data.extract_eicu import LAB_MAP as EICU_LAB_MAP

MIMIC_HOSP_DS = "physionet-data.mimiciv_v3_1_hosp"
MIMIC_ICU_DS = "physionet-data.mimiciv_v3_1_icu"
EICU_DS = "physionet-data.eicu_crd"

MIMIC_OUT = C.DATA_DIR / "mimic_full"
EICU_OUT = C.DATA_DIR / "eicu_full"

CHART_ITEM_IDS = sorted(set(sum(VITAL_ITEMS.values(), [])) | set(sum(GCS_ITEMS.values(), []))
                        | set(FIO2_ITEM) | set(TEMP_C_ITEM) | set(TEMP_F_ITEM))
LAB_ITEM_IDS = sorted(set(sum(LAB_ITEMS.values(), [])))
EICU_LAB_NAMES = sorted(set(sum(EICU_LAB_MAP.values(), [])))

# SQL-side antibiotic name filter, identical keyword list to extract_common.is_antibiotic
_ABX_SQL_OR = " OR ".join(f"LOWER(drug) LIKE '%{kw}%'" for kw in ANTIBIOTIC_KEYWORDS)
_ABX_SQL_OR_EICU = " OR ".join(f"LOWER(drugname) LIKE '%{kw}%'" for kw in ANTIBIOTIC_KEYWORDS)


def _run(sql: str, project: str):
    print(f"[bq] running query ({len(sql)} chars) ...")
    df = pandas_gbq.read_gbq(sql, project_id=project, progress_bar_type=None)
    print(f"[bq] -> {len(df)} rows, {len(df.columns)} cols")
    return df


def _write(df, path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(path, "wt", newline="") as f:
        df.to_csv(f, index=False)
    print(f"[bq] wrote {path}  ({len(df)} rows)")


def export_mimic(project: str):
    ids = ",".join(str(i) for i in CHART_ITEM_IDS)
    lab_ids = ",".join(str(i) for i in LAB_ITEM_IDS)

    _write(_run(f"""
        SELECT subject_id, gender, anchor_age, anchor_year
        FROM `{MIMIC_HOSP_DS}.patients`
    """, project), MIMIC_OUT / "hosp" / "patients.csv.gz")

    _write(_run(f"""
        SELECT subject_id, hadm_id, admittime
        FROM `{MIMIC_HOSP_DS}.admissions`
    """, project), MIMIC_OUT / "hosp" / "admissions.csv.gz")

    _write(_run(f"""
        SELECT subject_id, hadm_id, stay_id, intime, outtime
        FROM `{MIMIC_ICU_DS}.icustays`
    """, project), MIMIC_OUT / "icu" / "icustays.csv.gz")

    _write(_run(f"""
        SELECT stay_id, charttime, itemid, valuenum
        FROM `{MIMIC_ICU_DS}.chartevents`
        WHERE itemid IN ({ids}) AND valuenum IS NOT NULL
    """, project), MIMIC_OUT / "icu" / "chartevents.csv.gz")

    _write(_run(f"""
        SELECT subject_id, hadm_id, charttime, itemid, valuenum
        FROM `{MIMIC_HOSP_DS}.labevents`
        WHERE itemid IN ({lab_ids}) AND valuenum IS NOT NULL AND hadm_id IS NOT NULL
    """, project), MIMIC_OUT / "hosp" / "labevents.csv.gz")

    _write(_run(f"""
        SELECT subject_id, hadm_id, charttime, chartdate
        FROM `{MIMIC_HOSP_DS}.microbiologyevents`
        WHERE hadm_id IS NOT NULL
    """, project), MIMIC_OUT / "hosp" / "microbiologyevents.csv.gz")

    _write(_run(f"""
        SELECT subject_id, hadm_id, starttime, drug
        FROM `{MIMIC_HOSP_DS}.prescriptions`
        WHERE hadm_id IS NOT NULL AND starttime IS NOT NULL AND ({_ABX_SQL_OR})
    """, project), MIMIC_OUT / "hosp" / "prescriptions.csv.gz")


def export_eicu(project: str):
    lab_names = ",".join(f"'{n}'" for n in EICU_LAB_NAMES)

    _write(_run(f"""
        SELECT patientunitstayid, uniquepid, gender, age, hospitalid, unitdischargeoffset
        FROM `{EICU_DS}.patient`
    """, project), EICU_OUT / "patient.csv.gz")

    _write(_run(f"""
        SELECT patientunitstayid, observationoffset, temperature, sao2, heartrate,
               respiration, systemicsystolic, systemicdiastolic, systemicmean
        FROM `{EICU_DS}.vitalPeriodic`
    """, project), EICU_OUT / "vitalPeriodic.csv.gz")

    _write(_run(f"""
        SELECT patientunitstayid, observationoffset, noninvasivesystolic,
               noninvasivediastolic, noninvasivemean
        FROM `{EICU_DS}.vitalAperiodic`
    """, project), EICU_OUT / "vitalAperiodic.csv.gz")

    _write(_run(f"""
        SELECT patientunitstayid, labresultoffset, labname, labresult
        FROM `{EICU_DS}.lab`
        WHERE labname IN ({lab_names}) AND labresult IS NOT NULL
    """, project), EICU_OUT / "lab.csv.gz")

    _write(_run(f"""
        SELECT patientunitstayid, culturetakenoffset
        FROM `{EICU_DS}.microLab`
    """, project), EICU_OUT / "microLab.csv.gz")

    _write(_run(f"""
        SELECT patientunitstayid, drugstartoffset, drugname, drugordercancelled
        FROM `{EICU_DS}.medication`
        WHERE drugstartoffset IS NOT NULL AND ({_ABX_SQL_OR_EICU})
    """, project), EICU_OUT / "medication.csv.gz")

    _write(_run(f"""
        SELECT patientunitstayid, eyes, motor, verbal, fio2
        FROM `{EICU_DS}.apacheApsVar`
    """, project), EICU_OUT / "apacheApsVar.csv.gz")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project", required=True, help="Your GCP project ID (used to run/bill the queries)")
    ap.add_argument("--only", choices=["mimic", "eicu"], help="Export just one dataset")
    args = ap.parse_args()

    if args.only != "eicu":
        print("=" * 60, "\nMIMIC-IV\n", "=" * 60, sep="")
        export_mimic(args.project)
    if args.only != "mimic":
        print("=" * 60, "\neICU-CRD\n", "=" * 60, sep="")
        export_eicu(args.project)

    print("\nDone. Next: python -m research.data.extract_mimic && "
          "python -m research.data.extract_eicu && python -m research.run_real_pipeline")


if __name__ == "__main__":
    main()
