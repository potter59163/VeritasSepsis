"""
Cross-hospital validation (RQ3, RQ4) — the heart of the analysis.

Trains were done on MIMIC (internal). Here we score each feature-set model on:
  • INTERNAL  = held-out MIMIC test stays (from train/split.json)
  • EXTERNAL  = the entire eICU cohort (a different charting culture)

and quantify, per feature set, the performance drop and calibration drift. The
expected signature: the observation-process model keeps high MIMIC AUROC but
collapses on eICU with a large ECE/Brier blow-up, while the physiology model
stays comparatively stable — directly demonstrating CLAUDE.md's "cheating AI".

Also scores the qSOFA / NEWS2 rule baselines (RQ1).
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd
import xgboost as xgb

from research import config as C
from research.features.build_features import (
    build_feature_matrix, get_feature_columns, imputed_fraction, model_inputs,
)
from research.validate.calibration import calibration_report, reliability_points, roc_points
from research.baselines.clinical_scores import qsofa_series, news2_series, gcs_last_series

MODEL_NAMES = {"A_physio": "physio_only", "B_obs": "obsproc_only", "AB_combined": "combined"}


def _load_model(name: str):
    clf = xgb.XGBClassifier()
    clf.load_model(C.ARTIFACTS_DIR / f"{name}.json")
    meta = json.loads((C.ARTIFACTS_DIR / f"{name}.meta.json").read_text())
    return clf, meta


def run():
    split = json.loads((C.ARTIFACTS_DIR / "split.json").read_text())
    internal_test_stays = set(split["internal_test_stays"])

    mimic = build_feature_matrix(C.INTERNAL_DATASET)
    eicu = build_feature_matrix(C.EXTERNAL_DATASET)
    mimic_test = mimic[mimic.stay_id.isin(internal_test_stays)].reset_index(drop=True)

    results = {"feature_sets": {}, "baselines": {}, "meta": {
        "internal": C.INTERNAL_DATASET, "external": C.EXTERNAL_DATASET,
        "prediction_horizon_h": C.PREDICTION_HORIZON_H, "seed": C.SEED,
        "internal_prevalence": float(mimic_test.label.mean()),
        "external_prevalence": float(eicu.label.mean()),
        # rows per variable filled with the MIMIC-train median -- the residual
        # missingness leak, and itself a cross-hospital difference worth reporting
        "phys_imputed_fraction": {"internal": imputed_fraction(mimic_test),
                                  "external": imputed_fraction(eicu)},
    }}

    print(f"\n{'feature set':14s} {'AUROC int':>9s} {'AUROC ext':>9s} {'drop%':>7s} "
          f"{'F1 int':>7s} {'F1 ext':>7s} {'ECE int':>8s} {'ECE ext':>8s} "
          f"{'Brier int':>9s} {'Brier ext':>9s}")
    print("-" * 88)

    for fs, name in MODEL_NAMES.items():
        clf, meta = _load_model(name)

        pin = clf.predict_proba(model_inputs(mimic_test, meta))[:, 1]
        pex = clf.predict_proba(model_inputs(eicu, meta))[:, 1]
        rin = calibration_report(mimic_test.label.values, pin, label=f"{name}@internal")
        rex = calibration_report(eicu.label.values, pex, label=f"{name}@external")

        drop = 100.0 * (rin["auroc"] - rex["auroc"]) / rin["auroc"] if rin["auroc"] else float("nan")
        results["feature_sets"][name] = {
            "feature_set": fs,
            "internal": rin, "external": rex,
            "auroc_drop_pct": drop,
            "auprc_drop_pct": 100.0 * (rin["auprc"] - rex["auprc"]) / rin["auprc"] if rin["auprc"] else float("nan"),
            "ece_increase": rex["ece"] - rin["ece"],
            "brier_increase": rex["brier"] - rin["brier"],
            "reliability": {
                "internal": reliability_points(mimic_test.label.values, pin),
                "external": reliability_points(eicu.label.values, pex),
            },
            "roc": {
                "internal": roc_points(mimic_test.label.values, pin),
                "external": roc_points(eicu.label.values, pex),
            },
        }
        print(f"{name:14s} {rin['auroc']:9.3f} {rex['auroc']:9.3f} {drop:6.1f}% "
              f"{rin['best_f1']:7.3f} {rex['best_f1']:7.3f} "
              f"{rin['ece']:8.3f} {rex['ece']:8.3f} {rin['brier']:9.4f} {rex['brier']:9.4f}")

    # rule-based baselines (RQ1) — score qSOFA / NEWS2 as risk proxies
    print("-" * 88)
    for label, ds, dataset_name in [("internal", mimic_test, C.INTERNAL_DATASET),
                                     ("external", eicu, C.EXTERNAL_DATASET)]:
        gcs = gcs_last_series(dataset_name, ds)
        q = qsofa_series(ds, gcs=gcs).values.astype(float)
        n2 = news2_series(ds, gcs=gcs).values.astype(float)
        rq = calibration_report(ds.label.values, q / 3.0, label=f"qsofa@{label}")
        rn = calibration_report(ds.label.values, n2 / n2.max() if n2.max() else n2, label=f"news2@{label}")
        results["baselines"].setdefault("qsofa", {})[label] = rq
        results["baselines"].setdefault("news2", {})[label] = rn
        print(f"{'qSOFA/'+label:14s} AUROC={rq['auroc']:.3f} F1={rq['best_f1']:.3f}   "
              f"{'NEWS2/'+label:14s} AUROC={rn['auroc']:.3f} F1={rn['best_f1']:.3f}")

    (C.OUTPUTS_DIR / "cross_hospital.json").write_text(json.dumps(results, indent=2))
    print(f"\n[validate] wrote {C.OUTPUTS_DIR / 'cross_hospital.json'}")
    return results


if __name__ == "__main__":
    run()
