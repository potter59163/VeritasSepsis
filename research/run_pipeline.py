"""
VeritasSepsis — end-to-end research pipeline runner.

Runs the full chain on synthetic data and exports product-ready aggregate
results. Everything is seeded and logged for reproducibility (CLAUDE.md §8.5).

    python -m research.run_pipeline                 # full run (regenerates data)
    python -m research.run_pipeline --skip-generate # reuse existing synthetic data

Stages: generate -> features/label check -> train -> cross-hospital validate
        -> SHAP -> export to app/backend/data.
"""
from __future__ import annotations

import argparse
import time

from research import config as C


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-generate", action="store_true", help="reuse existing synthetic data")
    ap.add_argument("--n-mimic", type=int, default=1400)
    ap.add_argument("--n-eicu", type=int, default=1400)
    ap.add_argument("--n-eicu-hospitals", type=int, default=16)
    args = ap.parse_args()

    t0 = time.time()
    print("=" * 70)
    print(f"VeritasSepsis pipeline | seed={C.SEED} | horizon={C.PREDICTION_HORIZON_H}h")
    print("=" * 70)

    if not args.skip_generate:
        print("\n[1/5] Generating synthetic cohorts ...")
        import sys
        from research.data import synthetic_generator
        sys.argv = ["gen", "--n-mimic", str(args.n_mimic), "--n-eicu", str(args.n_eicu),
                    "--n-eicu-hospitals", str(args.n_eicu_hospitals)]
        synthetic_generator.main()
    else:
        print("\n[1/5] Reusing existing synthetic cohorts.")

    print("\n[2/5] Sepsis-3 labeler sanity check (real-data path vs ground truth) ...")
    from research.labeling.sepsis3 import _validate as label_validate
    label_validate()

    print("\n[3/5] Training XGBoost models (physio / obs-process / combined) ...")
    from research.train.train_xgboost import train_all
    train_all()

    print("\n[4/5] Cross-hospital validation (MIMIC internal vs eICU external) ...")
    from research.validate.cross_hospital import run as validate_run
    validate_run()

    print("\n[5/5] SHAP + lead-time + OOD guard + product export ...")
    from research.shap_analysis.shap_explain import run as shap_run
    shap_run()
    from research.validate.lead_time import run as lead_run
    lead_run()
    from research.validate.ood import run as ood_run
    ood_run()
    from research.validate.robustness import run as robust_run
    robust_run()
    from research.export_product import export
    export()

    print(f"\nDone in {time.time() - t0:.1f}s. Product data is in {C.APP_DATA_DIR}")
    print("  (run `python -m app.backend.precompute_demos` to refresh demo predictions "
          "with the OOD guard applied)")


if __name__ == "__main__":
    main()
