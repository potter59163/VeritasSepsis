"""
VeritasSepsis — end-to-end pipeline run against REAL (deidentified) PhysioNet
demo data, instead of the synthetic cohorts.

Prereq: research/data/extract_mimic.py and research/data/extract_eicu.py have
already been run (they populate research/data/real_demo/{mimic,eicu}/ with
stays.csv/hourly.csv/events.csv). This script then runs Sepsis-3 labeling
itself (step 1) so the whole real-data flow is three commands:

    python -m research.data.extract_mimic
    python -m research.data.extract_eicu
    python -m research.run_real_pipeline

This script does NOT touch the synthetic-based artifacts/outputs or the
shipped app/backend/data/*.json product files -- it points config.ARTIFACTS_DIR
/ config.OUTPUTS_DIR at dedicated *_real_demo directories for the duration of
this run, and never calls export_product.export().

    python -m research.run_real_pipeline

CLAUDE.md SS2.2: never paste row-level output from this run into any LLM/chat
context -- only the aggregate metrics this script prints/writes are safe.
"""
from __future__ import annotations

import argparse
import os
import time

os.environ["VERITAS_DATA_SOURCE"] = "real_demo"

from research import config as C  # noqa: E402  (must import after setting env var)

C.ARTIFACTS_DIR = C.RESEARCH_DIR / "artifacts_real_demo"
C.OUTPUTS_DIR = C.RESEARCH_DIR / "outputs_real_demo"
C.ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
C.OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)


def _label_and_merge():
    """Compute Sepsis-3 sepsis/onset_hour on the real extractions and merge them
    into each stays.csv (idempotent -- drops any prior sepsis/onset columns
    first). The extractors produce sepsis-free stays; labeling lives here so the
    real-data flow is self-contained and re-runnable."""
    import pandas as pd
    from research.labeling.sepsis3 import label_sepsis
    for ds in (C.INTERNAL_DATASET, C.EXTERNAL_DATASET):
        d = C.ACTIVE_DATA_DIR / ds
        stays = pd.read_csv(d / "stays.csv")
        stays = stays[[c for c in stays.columns if c not in ("sepsis", "onset_hour")]]
        hourly = pd.read_csv(d / "hourly.csv")
        events = pd.read_csv(d / "events.csv")
        pred = label_sepsis(hourly, events, stays)
        m = stays.merge(pred, on="stay_id")
        m["sepsis"] = m["predicted_sepsis"]
        m["onset_hour"] = m["predicted_onset_hour"]
        m = m.drop(columns=["predicted_sepsis", "predicted_onset_hour"])
        m.to_csv(d / "stays.csv", index=False)
        print(f"[label] {ds}: stays={len(m)} sepsis_prev={m['sepsis'].mean():.4f}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--labels-only", action="store_true",
                     help="run just the Sepsis-3 labeling step and print prevalence, "
                          "then stop -- a fast (~1-2min) sanity check on a labeling "
                          "change before committing to the full ~40min train+validate+"
                          "SHAP run. Re-run without this flag once the prevalence looks "
                          "reasonable.")
    args = ap.parse_args()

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

    print("\n[1/4] Sepsis-3 labeling of the real extractions ...")
    _label_and_merge()

    if args.labels_only:
        print(f"\n--labels-only: stopping here after {time.time() - t0:.1f}s "
              f"(skipped train/validate/SHAP). Re-run without --labels-only for the "
              f"full pipeline once this prevalence looks reasonable.")
        return

    print("\n[2/4] Training XGBoost models on real MIMIC (physio / obs-process / combined) ...")
    from research.train.train_xgboost import train_all
    train_all()

    print("\n[3/4] Cross-hospital validation (real MIMIC internal vs real eICU external) ...")
    from research.validate.cross_hospital import run as validate_run
    validate_run()

    print("\n[4/4] SHAP analysis (real data) ...")
    from research.shap_analysis.shap_explain import run as shap_run
    shap_run()

    print(f"\nDone in {time.time() - t0:.1f}s. Real-data artifacts/outputs are in "
          f"{C.ARTIFACTS_DIR} / {C.OUTPUTS_DIR} (gitignored, never shipped to the product).")


if __name__ == "__main__":
    main()
