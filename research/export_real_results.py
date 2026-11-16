"""
Exports AGGREGATE validation metrics from the real-data pipeline run
(research/outputs_real_demo/) into the product, for the "Validated on real
clinical data" section of the Cross-Hospital Trust dashboard.

CRITICAL DISTINCTION (per MIMIC's own derived-data guidelines -- a derived
model must be shared under the same PhysioNet DUA as the source data, not
distributed publicly):
  - This script copies ONLY aggregate statistics (AUROC/AUPRC/ECE/Brier,
    ROC/reliability curve POINTS, SHAP importance rankings) -- the same
    category of numbers any published paper using MIMIC-IV/eICU reports.
  - It NEVER copies the real-data-trained model weights
    (research/artifacts_real_demo/*.json) into the product. Live prediction
    (Page 1) keeps using the synthetic-trained models; this section is
    validation evidence only, not a live real-data model.

Run after research/run_real_pipeline.py has produced outputs_real_demo/.
"""
from __future__ import annotations

import json

from research import config as C

REAL_OUTPUTS = C.RESEARCH_DIR / "outputs_real_demo"
MODEL_NAMES = ["physio_only", "obsproc_only", "combined"]


def _slim_metrics(rep: dict) -> dict:
    return {k: rep[k] for k in ("auroc", "auprc", "brier", "ece", "n", "prevalence",
                                 "best_f1", "best_f1_threshold") if k in rep}


def export():
    cross_path = REAL_OUTPUTS / "cross_hospital.json"
    shap_path = REAL_OUTPUTS / "shap.json"
    if not cross_path.exists() or not shap_path.exists():
        print(f"[export_real] missing {cross_path} or {shap_path} -- "
              f"run research/run_real_pipeline.py first")
        return

    cross = json.loads(cross_path.read_text())
    shap = json.loads(shap_path.read_text())

    models = {}
    for name in MODEL_NAMES:
        fs = cross["feature_sets"][name]
        models[name] = {
            "internal": _slim_metrics(fs["internal"]),
            "external": _slim_metrics(fs["external"]),
            "auroc_drop_pct": fs["auroc_drop_pct"],
            "process_reliance_ratio": shap["models"][name]["process_reliance_ratio"],
            "reliability": fs["reliability"],
            "roc": fs["roc"],
        }

    out = {
        "meta": {
            **cross["meta"],
            "n_internal_stays": None,   # filled below if available
            "n_external_stays": None,
            "note": "Aggregate validation metrics from real, deidentified PhysioNet "
                    "MIMIC-IV + eICU data under credentialed access. No patient rows "
                    "and no real-data-trained model weights are included -- only "
                    "statistical summaries, the same category of result any published "
                    "paper using these datasets reports.",
        },
        "models": models,
        "rq4_correlation": shap["rq4_correlation"],
        "baselines": cross.get("baselines", {}),
    }

    # best-effort stay counts from the extraction (aggregate counts only)
    for key, dataset in (("n_internal_stays", C.INTERNAL_DATASET), ("n_external_stays", C.EXTERNAL_DATASET)):
        stays_path = C.REAL_DEMO_DIR / dataset / "stays.csv"
        if stays_path.exists():
            with open(stays_path, encoding="utf-8") as f:
                out["meta"][key] = sum(1 for _ in f) - 1  # minus header, no row content read

    # Extra aggregates for the report's chapter 4 (all optional; the report shows a
    # placeholder for anything missing). Counts and rankings only -- no rows leave this script.
    out["cohort"] = {}
    for role, dataset in (("internal", C.INTERNAL_DATASET), ("external", C.EXTERNAL_DATASET)):
        stays_path = C.REAL_DEMO_DIR / dataset / "stays.csv"
        if not stays_path.exists():
            continue
        import pandas as pd
        cols = [c for c in ("stay_id", "patient_id", "sepsis") if c in pd.read_csv(stays_path, nrows=0).columns]
        s = pd.read_csv(stays_path, usecols=cols)
        out["cohort"][role] = {
            "n_stays": int(len(s)),
            "n_patients": int(s["patient_id"].nunique()) if "patient_id" in s else None,
            "n_septic_stays": int(s["sepsis"].sum()) if "sepsis" in s else None,
        }
    for name in MODEL_NAMES:
        top = shap["models"][name].get("top_features")
        if top:
            out["models"][name]["top_features"] = top[:10]
    lead_path = REAL_OUTPUTS / "lead_time.json"
    if lead_path.exists():
        out["lead_time"] = json.loads(lead_path.read_text())

    for target_dir in (C.APP_DATA_DIR, C.PROJECT_DIR / "app" / "frontend" / "data"):
        target_dir.mkdir(parents=True, exist_ok=True)
        (target_dir / "real_validation.json").write_text(json.dumps(out, indent=2))
        print(f"[export_real] wrote {target_dir / 'real_validation.json'}")

    print(f"[export_real] internal stays={out['meta']['n_internal_stays']}  "
          f"external stays={out['meta']['n_external_stays']}")
    print("[export_real] NOTE: model weights were NOT copied -- live prediction "
          "still runs the synthetic-trained models.")


if __name__ == "__main__":
    export()
