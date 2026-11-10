"""
Train XGBoost sepsis-prediction models — one per ablation feature set.

Trains on the INTERNAL hospital (MIMIC) only. The three models
(physio_only / obsproc_only / combined) are saved with XGBoost's native
`save_model` (.json) plus a sidecar metadata JSON (feature order, imputation
medians, internal metrics, versions, seed) — never pickle (REFERENCE.md §6.2).

Splitting is GROUP-wise on patient_id so none of a patient's stays (or hours)
straddle train/test -- MIMIC patients can have several ICU stays, so grouping
on stay_id alone leaked a readmitted patient across the split. The held-out
internal-test stay_ids are persisted so the validation step scores the same
split.
"""
from __future__ import annotations

import json
import platform
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import sklearn
import xgboost as xgb
from sklearn.model_selection import GroupShuffleSplit

from research import config as C
from research.features.build_features import (
    build_feature_matrix, get_feature_columns, imputed_fraction, model_inputs,
)

MODEL_NAMES = {"A_physio": "physio_only", "B_obs": "obsproc_only", "AB_combined": "combined"}


def _xgb_params() -> dict:
    # No scale_pos_weight: re-weighting positives by neg/pos (~11x on the real
    # MIMIC hours) scales every predicted odds by roughly that factor, so Brier/
    # ECE would measure the weighting instead of the cross-hospital calibration
    # drift RQ3 asks about (it gave an internal ECE of ~0.20 at AUROC 0.90).
    return dict(
        n_estimators=350,
        max_depth=5,
        learning_rate=0.05,
        subsample=0.85,
        colsample_bytree=0.85,
        reg_lambda=1.5,
        min_child_weight=5,
        tree_method="hist",
        eval_metric="aucpr",
        random_state=C.SEED,
        n_jobs=0,
    )


def train_all(test_size: float = 0.30):
    print(f"[train] building MIMIC feature matrix (seed={C.SEED}) ...")
    df = build_feature_matrix(C.INTERNAL_DATASET)

    # group split by patient so all of a patient's stays are wholly in train OR test
    gss = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=C.SEED)
    tr_idx, te_idx = next(gss.split(df, groups=df["patient_id"]))
    train_df, test_df = df.iloc[tr_idx], df.iloc[te_idx]
    print(f"[train] train rows={len(train_df)} stays={train_df.stay_id.nunique()} "
          f"patients={train_df.patient_id.nunique()} | "
          f"test rows={len(test_df)} stays={test_df.stay_id.nunique()} "
          f"patients={test_df.patient_id.nunique()} | "
          f"train prev={train_df.label.mean():.4f}")

    # persist split for reproducible validation
    (C.ARTIFACTS_DIR / "split.json").write_text(json.dumps({
        "internal_test_stays": sorted(test_df.stay_id.unique().tolist()),
        "split_by": "patient_id",
        "test_size": test_size, "seed": C.SEED,
    }))

    filled = imputed_fraction(train_df)
    print("[train] phys values filled with the train median (not measured yet): "
          + ", ".join(f"{v} {f:.1%}" for v, f in filled.items()))

    summary = []
    for fs, name in MODEL_NAMES.items():
        cols = get_feature_columns(df, fs)
        # training-set medians: the fill for phys__* gaps (model_inputs) and what
        # the product backend substitutes for an input left blank
        medians = train_df[cols].median(numeric_only=True).round(4).to_dict()
        fill = {"feature_names": list(cols), "imputation_medians": medians}
        X_tr, y_tr = model_inputs(train_df, fill), train_df["label"].values
        X_te, y_te = model_inputs(test_df, fill), test_df["label"].values

        clf = xgb.XGBClassifier(**_xgb_params())
        clf.fit(X_tr, y_tr)

        # internal-test metrics
        p_te = clf.predict_proba(X_te)[:, 1]
        from research.validate.calibration import calibration_report
        rep = calibration_report(y_te, p_te, label=f"{name}@internal")

        # save model + sidecar meta
        model_path = C.ARTIFACTS_DIR / f"{name}.json"
        clf.save_model(model_path)
        meta = {
            "model_name": name,
            "feature_set": fs,
            "feature_names": list(cols),
            "n_features": len(cols),
            "positive_class_index": 1,
            "imputation_medians": medians,
            "phys_imputed_fraction": filled if any(c.startswith("phys__") for c in cols) else {},
            "internal_metrics": rep,
            "train_prevalence": float(y_tr.mean()),
            "xgboost_version": xgb.__version__,
            "sklearn_version": sklearn.__version__,
            "python_version": platform.python_version(),
            "seed": C.SEED,
            "trained_at": datetime.now(timezone.utc).isoformat(),
            "units": "logit",
            "disclaimer": "Decision support only — not a diagnosis. Trained on "
                          f"{'real, credentialed PhysioNet' if C.DATA_SOURCE == 'real_demo' else 'synthetic'} data.",
        }
        (C.ARTIFACTS_DIR / f"{name}.meta.json").write_text(json.dumps(meta, indent=2))

        print(f"[train] {name:13s} feats={len(cols):3d}  internal "
              f"AUROC={rep['auroc']:.3f} AUPRC={rep['auprc']:.3f} F1={rep['best_f1']:.3f} "
              f"Brier={rep['brier']:.4f} ECE={rep['ece']:.3f}")
        summary.append(rep)

    return summary


if __name__ == "__main__":
    train_all()
