"""
SHAP analysis — quantify how much each model leans on the observation-process
"cheat" (RQ2) and link that reliance to the cross-hospital drop (RQ4).

process_reliance_ratio = Σ|SHAP| over obs__* features / Σ|SHAP| over all features
computed on the A+B (combined) model, over a sample of held-out internal-test
rows (never training rows). A high ratio means the model's accuracy is built on
measurement behaviour rather than physiology.

RQ4: across the three feature-set models, plot/compare B-reliance vs AUROC drop.
By construction physio_only has reliance 0 and obsproc_only reliance 1; the
interesting, learned value is the combined model's ratio.
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd
import shap
import xgboost as xgb

from research import config as C
from research.features.build_features import build_feature_matrix, get_feature_columns, model_inputs

MODEL_NAMES = {"A_physio": "physio_only", "B_obs": "obsproc_only", "AB_combined": "combined"}


def _load(name):
    clf = xgb.XGBClassifier()
    clf.load_model(C.ARTIFACTS_DIR / f"{name}.json")
    meta = json.loads((C.ARTIFACTS_DIR / f"{name}.meta.json").read_text())
    return clf, meta


def _mean_abs_shap(clf, X: pd.DataFrame) -> pd.Series:
    explainer = shap.TreeExplainer(clf.get_booster())
    sv = explainer.shap_values(X)
    if isinstance(sv, list):           # some versions return [neg, pos]
        sv = sv[1]
    return pd.Series(np.abs(sv).mean(axis=0), index=X.columns)


def run(sample_n: int = 4000):
    # explain the held-out internal-test stays -- the rows the internal metrics
    # are scored on -- not rows the models were fit to
    split = json.loads((C.ARTIFACTS_DIR / "split.json").read_text())
    test_stays = set(split["internal_test_stays"])
    df = build_feature_matrix(C.INTERNAL_DATASET)
    df = df[df["stay_id"].isin(test_stays)].reset_index(drop=True)
    rng = np.random.default_rng(C.SEED)
    if len(df) > sample_n:
        df = df.iloc[rng.choice(len(df), sample_n, replace=False)].reset_index(drop=True)

    cross = json.loads((C.OUTPUTS_DIR / "cross_hospital.json").read_text())

    out = {"explained_on": "internal_test", "models": {}, "rq4": []}
    for fs, name in MODEL_NAMES.items():
        clf, meta = _load(name)
        cols = meta["feature_names"]
        mabs = _mean_abs_shap(clf, model_inputs(df, meta))

        obs_mass = float(mabs[[c for c in cols if c.startswith("obs__")]].sum())
        total_mass = float(mabs.sum())
        reliance = obs_mass / total_mass if total_mass else 0.0

        top = (mabs.sort_values(ascending=False).head(15)
               .rename_axis("feature").reset_index(name="mean_abs_shap"))
        top["group"] = np.where(top["feature"].str.startswith("obs__"), "observation", "physiology")

        drop = cross["feature_sets"][name]["auroc_drop_pct"]
        out["models"][name] = {
            "feature_set": fs,
            "process_reliance_ratio": reliance,
            "auroc_drop_pct": drop,
            "top_features": top.to_dict(orient="records"),
        }
        out["rq4"].append({"model": name, "process_reliance_ratio": reliance,
                           "auroc_drop_pct": drop})
        print(f"[shap] {name:13s} process_reliance={reliance:.3f}  auroc_drop={drop:5.1f}%")

    # RQ4 correlation across the three models
    r = pd.DataFrame(out["rq4"])
    corr = float(r["process_reliance_ratio"].corr(r["auroc_drop_pct"]))
    out["rq4_correlation"] = corr
    print(f"[shap] RQ4 corr(process_reliance, auroc_drop) = {corr:+.3f}")

    (C.OUTPUTS_DIR / "shap.json").write_text(json.dumps(out, indent=2))
    print(f"[shap] wrote {C.OUTPUTS_DIR / 'shap.json'}")
    return out


if __name__ == "__main__":
    run()
