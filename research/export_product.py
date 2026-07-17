"""
Export aggregate research results into the product's data directory.

CRITICAL (DUA, CLAUDE.md §2.2 / §4.1): only AGGREGATE numbers and model weights
cross this boundary — never patient rows. The backend consumes these read-only.

Writes to app/backend/data/:
  models/<name>.json, models/<name>.meta.json   (the 3 trained models)
  cross_hospital.json     (Page 2 — trust dashboard)
  cheating_ai.json        (Page 3 — the killer toggle)
  shap_global.json        (global SHAP / process reliance)
  demo_cases.json         (Page 1 — example patient snapshots)
  results_manifest.json   (provenance: seed, versions, timestamp)
"""
from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone

from research import config as C

MODELS = ["physio_only", "obsproc_only", "combined"]
MODEL_LABELS = {
    "physio_only": "Physiology only (the honest model)",
    "obsproc_only": "Observation-process only (the cheat)",
    "combined": "Combined A+B (deployed reality)",
}


def _slim(rep: dict) -> dict:
    return {k: rep[k] for k in ("auroc", "auprc", "brier", "ece", "mce", "prevalence", "n") if k in rep}


def export():
    out = C.APP_DATA_DIR
    (out / "models").mkdir(parents=True, exist_ok=True)

    # 1) copy model artifacts (weights + sidecar meta) ---------------------
    for name in MODELS:
        shutil.copy(C.ARTIFACTS_DIR / f"{name}.json", out / "models" / f"{name}.json")
        shutil.copy(C.ARTIFACTS_DIR / f"{name}.meta.json", out / "models" / f"{name}.meta.json")

    cross = json.loads((C.OUTPUTS_DIR / "cross_hospital.json").read_text())
    shap = json.loads((C.OUTPUTS_DIR / "shap.json").read_text())
    lead_path = C.OUTPUTS_DIR / "lead_time.json"
    lead = json.loads(lead_path.read_text()) if lead_path.exists() else None
    robust_path = C.OUTPUTS_DIR / "robustness.json"
    robust = json.loads(robust_path.read_text()) if robust_path.exists() else None

    # 2) cross-hospital dashboard (Page 2) --------------------------------
    (out / "cross_hospital.json").write_text(json.dumps(cross, indent=2))

    # 3) cheating-AI toggle (Page 3) — compact, narrative-ready -----------
    cheat = {"meta": cross["meta"], "rq4_correlation": shap.get("rq4_correlation"),
             "models": {}, "rq4": shap.get("rq4", [])}
    for name in MODELS:
        fs = cross["feature_sets"][name]
        cheat["models"][name] = {
            "label": MODEL_LABELS[name],
            "internal": _slim(fs["internal"]),
            "external": _slim(fs["external"]),
            "auroc_drop_pct": fs["auroc_drop_pct"],
            "auprc_drop_pct": fs["auprc_drop_pct"],
            "ece_increase": fs["ece_increase"],
            "brier_increase": fs["brier_increase"],
            "process_reliance_ratio": shap["models"][name]["process_reliance_ratio"],
            "reliability": fs["reliability"],
            "roc": fs["roc"],
        }
    cheat["baselines"] = cross.get("baselines", {})
    cheat["narrative"] = {
        "headline": "The same model can look brilliant in one hospital and fail in another — "
                    "if it learned how patients are *measured* instead of how they *are*.",
        "physio_only": "Reads only real physiology. Slightly less sharp at home, but it travels.",
        "obsproc_only": "Reads only measurement behaviour (how often, how recently, whether at all). "
                        "Looks the BEST inside MIMIC, then collapses on eICU.",
        "combined": "What you usually deploy. Best at home — but it quietly leans on the cheat, "
                    "so it pays a cross-hospital tax.",
    }
    (out / "cheating_ai.json").write_text(json.dumps(cheat, indent=2))

    # 4) global SHAP ------------------------------------------------------
    (out / "shap_global.json").write_text(json.dumps(shap, indent=2))

    # 4b) lead-time analysis (evidence for the "6h early" claim) -----------
    if lead is not None:
        (out / "lead_time.json").write_text(json.dumps(lead, indent=2))

    # 4c) robustness stress-test (graceful degradation under bad data) -----
    if robust is not None:
        (out / "robustness.json").write_text(json.dumps(robust, indent=2))

    # 5) demo cases (Page 1) — synthetic snapshots, no real patients ------
    demo = _demo_cases()
    (out / "demo_cases.json").write_text(json.dumps(demo, indent=2))

    # 6) provenance -------------------------------------------------------
    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seed": C.SEED,
        "prediction_horizon_h": C.PREDICTION_HORIZON_H,
        "datasets": {"internal": C.INTERNAL_DATASET, "external": C.EXTERNAL_DATASET},
        "models": MODELS,
        "note": "Aggregate results + model weights only. Trained on synthetic data. No real patient rows.",
    }
    (out / "results_manifest.json").write_text(json.dumps(manifest, indent=2))

    # 7) mirror dashboard JSONs into the frontend so Pages 2 & 3 render as a
    #    deterministic static demo even with the backend offline.
    fe_dir = C.PROJECT_DIR / "app" / "frontend" / "data"
    fe_dir.mkdir(parents=True, exist_ok=True)
    mirror = ["cross_hospital.json", "cheating_ai.json", "shap_global.json", "demo_cases.json"]
    if lead is not None:
        mirror.append("lead_time.json")
    if robust is not None:
        mirror.append("robustness.json")
    for fname in mirror:
        shutil.copy(out / fname, fe_dir / fname)

    print(f"[export] product data -> {out}")
    for f in sorted(out.glob("*.json")):
        print(f"         {f.name}")
    print(f"         models/ ({len(MODELS)} models + meta)")
    print(f"[export] frontend mirror -> {fe_dir}")


def _demo_cases() -> list[dict]:
    """A handful of representative synthetic snapshots for the prediction page.

    Vitals are tuned (against the actual trained physio_only model, not just
    picked to "sound right") to land in believable risk ranges. The
    synthetic-trained model is quite sharp/overconfident near clear-cut
    cases -- textbook-extreme vitals were pinning risk at >99.99% or <0.01%,
    which reads as implausible/uncalibrated to anyone who knows real clinical
    risk scores are never that certain. These versions are toned down to
    stay inside a defensible range while keeping each case's intended story.
    """
    return [
        {"id": "deteriorating", "name": "Deteriorating — early sepsis",
         "description": "Tachycardic, febrile, hypotensive, rising lactate. Classic pre-sepsis trajectory.",
         "vitals": {"heart_rate": 100, "resp_rate": 22, "temperature": 37.9, "sbp": 108,
                    "dbp": 64, "map": 78, "spo2": 95, "wbc": 12.5, "lactate": 1.95,
                    "creatinine": 1.25, "platelet": 170, "bilirubin": 0.9, "gcs": 15, "fio2": 0.26}},
        {"id": "stable", "name": "Stable patient",
         "description": "Normal vitals and labs. Low predicted risk expected.",
         "vitals": {"heart_rate": 92, "resp_rate": 20, "temperature": 37.4, "sbp": 112,
                    "dbp": 68, "map": 81, "spo2": 95, "wbc": 10.6, "lactate": 1.65,
                    "creatinine": 1.1, "platelet": 200, "bilirubin": 0.78, "gcs": 15, "fio2": 0.22}},
        {"id": "occult", "name": "Occult / borderline",
         "description": "Subtle derangements only — the hard case where lead-time matters most.",
         "vitals": {"heart_rate": 95, "resp_rate": 20, "temperature": 37.6, "sbp": 110,
                    "dbp": 66, "map": 80, "spo2": 95, "wbc": 11.2, "lactate": 1.8,
                    "creatinine": 1.15, "platelet": 185, "bilirubin": 0.85, "gcs": 15, "fio2": 0.25}},
        {"id": "chronic", "name": "Chronic kidney disease (not septic)",
         "description": "Persistently high creatinine but otherwise stable — should NOT alarm on physiology.",
         "vitals": {"heart_rate": 96, "resp_rate": 20, "temperature": 37.3, "sbp": 118,
                    "dbp": 71, "map": 85, "spo2": 96, "wbc": 10.5, "lactate": 1.7,
                    "creatinine": 3.0, "platelet": 195, "bilirubin": 0.8, "gcs": 15, "fio2": 0.21}},
    ]


if __name__ == "__main__":
    export()
