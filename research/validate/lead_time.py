"""
Lead-time analysis — how many hours BEFORE Sepsis-3 onset does the model's risk
first cross a decision threshold, on the internal (MIMIC) held-out test set?

This substantiates the headline "6 hours early" claim with evidence: the target
is a fixed 6h-ahead label, but in practice a physiology-driven model often starts
firing even earlier. We report the detection rate and the lead-time distribution
per alert threshold, for the shipped physiology model (and the combined model).

Purely additive: reads the already-trained artifacts + the same train/test split,
writes research/outputs/lead_time.json. It NEVER regenerates or overwrites the
cross-hospital / SHAP / cheating-AI results, so their published numbers are stable.
"""
from __future__ import annotations

import json

import numpy as np
import xgboost as xgb

from research import config as C
from research.features.build_features import build_feature_matrix, model_inputs

MODELS = {"physio_only": "A_physio", "combined": "AB_combined"}
THRESHOLDS = [0.2, 0.5]          # product's "watch" and "high" bands
MAX_LEAD_H = 24                  # histogram cap


def _load(name: str):
    clf = xgb.XGBClassifier()
    clf.load_model(C.ARTIFACTS_DIR / f"{name}.json")
    meta = json.loads((C.ARTIFACTS_DIR / f"{name}.meta.json").read_text())
    return clf, meta


def _model_lead(df, clf, meta, threshold: float) -> dict:
    d = df.copy()
    d["risk"] = clf.predict_proba(model_inputs(d, meta))[:, 1]
    leads = []
    n_septic = 0
    for _sid, g in d.groupby("stay_id"):
        n_septic += 1
        onset = g["onset_hour"].iloc[0]
        fired = g[(g["hour"] < onset) & (g["risk"] >= threshold)]
        if len(fired):
            leads.append(int(onset - fired["hour"].min()))
    leads = np.asarray(leads)
    hist_vals, hist_cnts = (np.unique(np.clip(leads, 0, MAX_LEAD_H), return_counts=True)
                            if len(leads) else (np.array([]), np.array([])))
    return {
        "threshold": threshold,
        "n_septic": int(n_septic),
        "n_detected": int(len(leads)),
        "detection_rate": float(len(leads) / n_septic) if n_septic else 0.0,
        "median_lead_h": float(np.median(leads)) if len(leads) else 0.0,
        "mean_lead_h": float(round(np.mean(leads), 2)) if len(leads) else 0.0,
        "pct_ge_6h": float(np.mean(leads >= 6)) if len(leads) else 0.0,
        "histogram": {int(k): int(v) for k, v in zip(hist_vals, hist_cnts)},
    }


def run() -> dict:
    split = json.loads((C.ARTIFACTS_DIR / "split.json").read_text())
    test_stays = set(split["internal_test_stays"])
    full = build_feature_matrix(C.INTERNAL_DATASET)
    septic_test = full[(full["stay_id"].isin(test_stays)) & (full["sepsis"] == 1)].reset_index(drop=True)

    out = {"dataset": C.INTERNAL_DATASET, "horizon_h": C.PREDICTION_HORIZON_H,
           "n_septic_test": int(septic_test["stay_id"].nunique()), "models": {}}
    print(f"[lead_time] internal test septic stays: {out['n_septic_test']}")
    for name, _fs in MODELS.items():
        clf, meta = _load(name)
        out["models"][name] = {str(t): _model_lead(septic_test, clf, meta, t) for t in THRESHOLDS}
        for t in THRESHOLDS:
            r = out["models"][name][str(t)]
            print(f"[lead_time] {name:12s} thr={t}: detect={r['detection_rate']:.0%} "
                  f"median_lead={r['median_lead_h']:.1f}h  mean={r['mean_lead_h']:.1f}h  "
                  f">=6h={r['pct_ge_6h']:.0%}")

    (C.OUTPUTS_DIR / "lead_time.json").write_text(json.dumps(out, indent=2))
    print(f"[lead_time] wrote {C.OUTPUTS_DIR / 'lead_time.json'}")
    return out


if __name__ == "__main__":
    run()
