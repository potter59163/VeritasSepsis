"""
VeritasSepsis API — FastAPI backend.

Serves: live single-patient sepsis risk + SHAP + qSOFA/NEWS2 (Page 1),
precomputed cross-hospital trust metrics (Page 2), and the "cheating AI" toggle
data (Page 3). Models + explainers load once in the lifespan handler.

Run:  uvicorn app.backend.main:app --reload --port 8000
  (from repo root, or `uvicorn main:app` from app/backend)
"""
from __future__ import annotations

import json
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

try:                                   # support both `app.backend.main` and `main`
    from app.backend.ml_service import MLService, qsofa, news2, MODEL_NAMES, DATA_DIR
    from app.backend.schemas import PatientVitals, RiskResponse, ModelName
except ImportError:                    # running from app/backend/
    from ml_service import MLService, qsofa, news2, MODEL_NAMES, DATA_DIR
    from schemas import PatientVitals, RiskResponse, ModelName

DISCLAIMER = ("Decision support only — not a diagnosis. Trained on synthetic data for "
              "demonstration. Always rely on clinical judgement and local protocols.")

svc = MLService()
_manifest = json.loads((DATA_DIR / "results_manifest.json").read_text())
LEAD_TIME_H = int(_manifest.get("prediction_horizon_h", 6))


@asynccontextmanager
async def lifespan(app: FastAPI):
    svc.load()
    yield
    svc.models.clear(); svc.explainers.clear()


app = FastAPI(
    title="VeritasSepsis API",
    description="Explainable sepsis early-warning with cross-hospital trust analysis.",
    version="1.0.0",
    lifespan=lifespan,
)

_origins = os.getenv("FRONTEND_ORIGINS",
                     "http://localhost:3000,http://127.0.0.1:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in _origins],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok" if svc.loaded else "loading",
            "models": list(svc.models.keys()),
            "lead_time_hours": LEAD_TIME_H}


@app.get("/api/v1/meta")
def meta():
    return {
        "models": {n: {"label": svc.meta[n].get("model_name"),
                       "feature_set": svc.meta[n].get("feature_set"),
                       "n_features": svc.meta[n].get("n_features"),
                       "internal_metrics": svc.meta[n].get("internal_metrics")}
                   for n in MODEL_NAMES},
        "lead_time_hours": LEAD_TIME_H,
        "provenance": _manifest,
    }


@app.post("/api/v1/predict", response_model=RiskResponse)
def predict(vitals: PatientVitals, model: ModelName = Query("physio_only")):
    # NOTE: live bedside prediction uses the PHYSIOLOGY model by design — it is
    # the one proven stable across hospitals. The observation-process / combined
    # models need a measurement-frequency HISTORY and cannot score a single
    # snapshot meaningfully; they exist for the cross-hospital demo (Page 3).
    if not svc.loaded:
        raise HTTPException(503, "models not loaded")
    v = vitals.model_dump()
    result = svc.predict(model, v)
    q, qflag = qsofa(v)
    n2, n2risk = news2(v)
    return RiskResponse(
        model_name=result["model_name"],
        risk_probability=result["risk_probability"],
        lead_time_hours=LEAD_TIME_H,
        shap=result["shap"],
        baselines={"qsofa": q, "qsofa_flag": qflag, "news2": n2, "news2_risk": n2risk},
        input_check=result.get("input_check"),
        disclaimer=DISCLAIMER,
    )


@app.get("/api/v1/dashboard/cross-hospital")
def cross_hospital():
    return svc.dashboards["cross_hospital"]


@app.get("/api/v1/cheating-ai")
def cheating_ai():
    return svc.dashboards["cheating_ai"]


@app.get("/api/v1/shap-global")
def shap_global():
    return svc.dashboards["shap_global"]


@app.get("/api/v1/demo-cases")
def demo_cases():
    return svc.dashboards["demo_cases"]


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
