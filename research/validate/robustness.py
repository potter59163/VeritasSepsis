"""
Robustness stress-test — how gracefully does the deployed physiology model
degrade when the bedside data is imperfect?

Real charting is messy: values go missing, instruments add noise, and staff
mis-key numbers under pressure. A trustworthy decision-support tool should bend,
not snap, under those conditions. We take the held-out MIMIC test set and inject
three corruptions at increasing intensity, re-scoring at each level:

  • missing  — randomly blank out a fraction of feature values (filled with the
               training medians, exactly as at prediction time)
  • noise    — add Gaussian noise scaled by each feature's own spread
  • error    — decimal-point / gross data-entry mistakes on a fraction of cells

Purely additive: reads the trained physio_only artifact, writes robustness.json.
Seeded (config.SEED) for reproducibility.
"""
from __future__ import annotations

import json

import numpy as np
import xgboost as xgb
from sklearn.metrics import roc_auc_score, average_precision_score

from research import config as C
from research.features.build_features import build_feature_matrix, model_inputs

MODEL = "physio_only"
MISSING_LEVELS = [0.0, 0.1, 0.25, 0.5]        # fraction of cells blanked
NOISE_LEVELS = [0.0, 0.5, 1.0, 2.0]           # x each feature's std-dev
ERROR_LEVELS = [0.0, 0.05, 0.1, 0.2]          # fraction of cells decimal-point-shifted


def _score(clf, X, y) -> dict:
    p = clf.predict_proba(X)[:, 1]
    return {"auroc": float(roc_auc_score(y, p)), "auprc": float(average_precision_score(y, p))}


def run() -> dict:
    clf = xgb.XGBClassifier()
    clf.load_model(C.ARTIFACTS_DIR / f"{MODEL}.json")
    meta = json.loads((C.ARTIFACTS_DIR / f"{MODEL}.meta.json").read_text())
    cols = meta["feature_names"]
    split = json.loads((C.ARTIFACTS_DIR / "split.json").read_text())
    test = set(split["internal_test_stays"])

    df = build_feature_matrix(C.INTERNAL_DATASET)
    df = df[df["stay_id"].isin(test)].reset_index(drop=True)
    X0 = model_inputs(df, meta).to_numpy(dtype=float)
    y = df["label"].to_numpy()
    stds = np.nanstd(X0, axis=0)
    rng = np.random.default_rng(C.SEED)

    out = {"model": MODEL, "n_test_rows": int(len(y)), "prevalence": float(y.mean()),
           "baseline": _score(clf, model_inputs(df, meta), y), "corruptions": {}}

    def corrupt_missing(X, p):
        Xc = X.copy()
        Xc[rng.random(Xc.shape) < p] = np.nan
        return Xc

    def corrupt_noise(X, k):
        return X + rng.normal(0.0, 1.0, X.shape) * (k * stds)

    def corrupt_error(X, p):
        Xc = X.copy()
        mask = rng.random(Xc.shape) < p
        factor = rng.choice([0.1, 10.0], size=Xc.shape)   # decimal-point slip either way
        Xc[mask] = Xc[mask] * factor[mask]
        return Xc

    for name, levels, fn in [("missing", MISSING_LEVELS, corrupt_missing),
                             ("noise", NOISE_LEVELS, corrupt_noise),
                             ("error", ERROR_LEVELS, corrupt_error)]:
        series = []
        for lv in levels:
            Xc = X0 if lv == 0.0 else fn(X0, lv)
            import pandas as pd
            s = _score(clf, model_inputs(pd.DataFrame(Xc, columns=cols), meta), y)
            series.append({"level": lv, **s})
            print(f"[robust] {name:8s} level={lv:<5} AUROC={s['auroc']:.3f} AUPRC={s['auprc']:.3f}")
        out["corruptions"][name] = series

    (C.OUTPUTS_DIR / "robustness.json").write_text(json.dumps(out, indent=2))
    print(f"[robust] wrote {C.OUTPUTS_DIR / 'robustness.json'}")
    return out


if __name__ == "__main__":
    run()
