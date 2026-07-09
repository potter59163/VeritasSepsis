"""
Precompute predictions for the demo cases so Page 1 shows real results even when
the backend is offline (deterministic judge demo). Writes demo_predictions.json
into both backend/data and frontend/data.

Run after the research export:  python -m app.backend.precompute_demos
"""
from __future__ import annotations

import json
from pathlib import Path

try:
    from app.backend.ml_service import MLService, qsofa, news2, DATA_DIR
except ImportError:
    from ml_service import MLService, qsofa, news2, DATA_DIR

FRONTEND_DATA = Path(__file__).resolve().parents[1] / "frontend" / "data"


def main():
    svc = MLService()
    svc.load()
    cases = json.loads((DATA_DIR / "demo_cases.json").read_text())

    out = []
    for case in cases:
        v = dict(case["vitals"])
        pred = svc.predict("physio_only", v)
        q, qflag = qsofa(v)
        n2, n2risk = news2(v)
        out.append({
            **case,
            "result": {
                "model_name": pred["model_name"],
                "risk_probability": pred["risk_probability"],
                "lead_time_hours": 6,
                "shap": pred["shap"],
                "baselines": {"qsofa": q, "qsofa_flag": qflag, "news2": n2, "news2_risk": n2risk},
                "input_check": pred.get("input_check"),
            },
        })

    for d in (DATA_DIR, FRONTEND_DATA):
        d.mkdir(parents=True, exist_ok=True)
        (d / "demo_predictions.json").write_text(json.dumps(out, indent=2))
        print(f"[precompute] wrote {d / 'demo_predictions.json'}")


if __name__ == "__main__":
    main()
