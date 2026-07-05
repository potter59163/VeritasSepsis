"""
VeritasSepsis — end-to-end pipeline run against REAL (deidentified) PhysioNet
demo data, instead of the synthetic cohorts.

Prereq: research/data/extract_mimic.py and research/data/extract_eicu.py have
already been run (they populate research/data/real_demo/{mimic,eicu}/ with
stays.csv/hourly.csv/events.csv, and merge in Sepsis-3 sepsis/onset_hour
computed by research/labeling/sepsis3.py's label_sepsis()).

This script does NOT touch the synthetic-based artifacts/outputs or the
shipped app/backend/data/*.json product files -- it points config.ARTIFACTS_DIR
/ config.OUTPUTS_DIR at dedicated *_real_demo directories for the duration of
this run, and never calls export_product.export().

    python -m research.run_real_pipeline

CLAUDE.md SS2.2: never paste row-level output from this run into any LLM/chat
context -- only the aggregate metrics this script prints/writes are safe.
"""
from __future__ import annotations

import os
import time

os.environ["VERITAS_DATA_SOURCE"] = "real_demo"

from research import config as C  # noqa: E402  (must import after setting env var)

C.ARTIFACTS_DIR = C.RESEARCH_DIR / "artifacts_real_demo"
C.OUTPUTS_DIR = C.RESEARCH_DIR / "outputs_real_demo"
C.ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
C.OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)


def main():
    assert C.DATA_SOURCE == "real_demo", "expected VERITAS_DATA_SOURCE=real_demo"
    for ds in (C.INTERNAL_DATASET, C.EXTERNAL_DATASET):
        d = C.ACTIVE_DATA_DIR / ds
        assert (d / "stays.csv").exists(), (
            f"missing {d / 'stays.csv'} -- run extract_mimic.py / extract_eicu.py first"
        )

    t0 = time.time()
    print("=" * 70)
    print(f"VeritasSepsis REAL-DATA pipeline | source={C.ACTIVE_DATA_DIR} | seed={C.SEED}")
    print(f"artifacts -> {C.ARTIFACTS_DIR}")
    print(f"outputs   -> {C.OUTPUTS_DIR}")
    print("=" * 70)

    print("\n[1/3] Training XGBoost models on real MIMIC demo (physio / obs-process / combined) ...")
    from research.train.train_xgboost import train_all
    train_all()

    print("\n[2/3] Cross-hospital validation (real MIMIC internal vs real eICU external) ...")
    from research.validate.cross_hospital import run as validate_run
    validate_run()

    print("\n[3/3] SHAP analysis (real data) ...")
    from research.shap_analysis.shap_explain import run as shap_run
    shap_run()

    print(f"\nDone in {time.time() - t0:.1f}s. Real-data artifacts/outputs are in "
          f"{C.ARTIFACTS_DIR} / {C.OUTPUTS_DIR} (gitignored, never shipped to the product).")


if __name__ == "__main__":
    main()
