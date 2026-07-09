"""
ML service — loads the trained models + SHAP explainers ONCE at startup and
serves single-patient predictions with explanations.

Decoupled from the research package on purpose: the model's feature structure is
reconstructed from each model's sidecar metadata (feature_names + imputation
medians), so this backend deploys standalone with only app/backend/data.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
import shap
import xgboost as xgb

DATA_DIR = Path(__file__).resolve().parent / "data"
MODELS_DIR = DATA_DIR / "models"
MODEL_NAMES = ["physio_only", "obsproc_only", "combined"]

# matches research.config.OBS_INTERVAL_CAP — hours since last measurement cap
OBS_INTERVAL_CAP = 48.0

# physiological variables the model can actually consume (from feature prefixes)
SNAPSHOT_FIELDS = ["heart_rate", "resp_rate", "temperature", "sbp", "dbp", "map",
                   "spo2", "wbc", "lactate", "creatinine", "platelet", "bilirubin"]


class MLService:
    def __init__(self) -> None:
        self.models: dict[str, xgb.XGBClassifier] = {}
        self.meta: dict[str, dict] = {}
        self.explainers: dict[str, shap.TreeExplainer] = {}
        self.dashboards: dict[str, dict] = {}
        self.ood: dict | None = None

    # ── startup ───────────────────────────────────────────────
    def load(self) -> None:
        for name in MODEL_NAMES:
            clf = xgb.XGBClassifier()
            clf.load_model(MODELS_DIR / f"{name}.json")
            self.models[name] = clf
            self.meta[name] = json.loads((MODELS_DIR / f"{name}.meta.json").read_text())
            self.explainers[name] = shap.TreeExplainer(clf.get_booster())  # once, reused
        for f in DATA_DIR.glob("*.json"):
            self.dashboards[f.stem] = json.loads(f.read_text())
        # OOD input guard (optional) — Mahalanobis envelope, precomputed arrays
        ood_path = DATA_DIR / "ood.json"
        if ood_path.exists():
            self.ood = json.loads(ood_path.read_text())
            self._ood_mean = np.asarray(self.ood["mean"], dtype=float)
            self._ood_median = np.asarray(self.ood["median"], dtype=float)
            self._ood_cov_inv = np.asarray(self.ood["cov_inv"], dtype=float)

    # ── input sanity: is this snapshot inside the training envelope? ──
    def input_check(self, vitals: dict) -> dict | None:
        """Mahalanobis distance of the physiological snapshot from the training
        distribution. Flags physiologically-impossible input COMBINATIONS (each
        value in range, but jointly beyond anything seen in training) so the UI
        can warn rather than confidently score a likely data-entry error. Only
        ever raises a caution; it never claims an input is 'fine'."""
        if not self.ood:
            return None
        variables = self.ood["variables"]
        x = np.array([vitals.get(v) if vitals.get(v) is not None else self._ood_median[i]
                      for i, v in enumerate(variables)], dtype=float)
        x = np.where(np.isnan(x), self._ood_median, x)
        dx = x - self._ood_mean
        d2 = float(dx @ self._ood_cov_inv @ dx)
        thr = float(self.ood["threshold"])
        flagged = d2 > thr
        top_variable = None
        if flagged:
            contrib = dx * (self._ood_cov_inv @ dx)   # per-variable share of d^2
            top_variable = variables[int(np.argmax(contrib))]
        return {"flagged": flagged, "distance": round(d2, 1),
                "threshold": round(thr, 1), "top_variable": top_variable}

    @property
    def loaded(self) -> bool:
        return len(self.models) == len(MODEL_NAMES) and len(self.explainers) == len(MODEL_NAMES)

    # ── feature construction from a single snapshot ───────────
    def _build_row(self, name: str, vitals: dict) -> pd.DataFrame:
        meta = self.meta[name]
        feats = meta["feature_names"]
        medians = meta.get("imputation_medians", {})
        row = {}
        for f in feats:
            kind, var, agg = f.split("__")  # e.g. phys__heart_rate__last
            provided = vitals.get(var)
            if kind == "phys":
                row[f] = float(provided) if provided is not None else float(medians.get(f, np.nan))
            else:  # obs__var__{count,interval,missing} — single-timepoint semantics
                if agg == "count":
                    row[f] = 1.0 if provided is not None else 0.0
                elif agg == "interval":
                    row[f] = 0.0 if provided is not None else OBS_INTERVAL_CAP
                else:  # missing
                    row[f] = 0.0 if provided is not None else 1.0
        return pd.DataFrame([row])[feats]

    # ── prediction + SHAP ─────────────────────────────────────
    def predict(self, name: str, vitals: dict, top_k: int = 10) -> dict:
        clf, expl = self.models[name], self.explainers[name]
        X = self._build_row(name, vitals)

        proba = float(clf.predict_proba(X)[0, 1])

        sv = expl.shap_values(X)
        if isinstance(sv, list):
            sv = sv[1]
        sv = np.asarray(sv)[0]
        base = expl.expected_value
        base = float(base[1] if np.ndim(base) > 0 else base)
        raw_margin = base + float(sv.sum())

        contribs = []
        for i, f in enumerate(X.columns):
            var = f.split("__")[1]
            contribs.append({
                "feature": f,
                "value": (float(vitals[var]) if vitals.get(var) is not None else None),
                "shap": float(sv[i]),
                "group": "observation" if f.startswith("obs__") else "physiology",
            })
        contribs.sort(key=lambda c: abs(c["shap"]), reverse=True)

        return {
            "model_name": name,
            "risk_probability": proba,
            "shap": {
                "base_value": base,
                "raw_margin": raw_margin,
                "contributions": contribs[:top_k],
                "units": "logit",
                "top_k": top_k,
            },
            "input_check": self.input_check(vitals),
        }


# ── clinical baseline scores (decoupled mini-implementation) ──
def qsofa(vitals: dict) -> tuple[int, bool]:
    rr, sbp, gcs = vitals.get("resp_rate"), vitals.get("sbp"), vitals.get("gcs", 15)
    score = int((rr is not None and rr >= 22) + (sbp is not None and sbp <= 100)
                + (gcs is not None and gcs < 15))
    return score, score >= 2


def _b(x, fn):
    return fn(x) if x is not None else 0


def news2(vitals: dict) -> tuple[int, str]:
    def rr_(v): return 3 if v <= 8 else 1 if v <= 11 else 0 if v <= 20 else 2 if v <= 24 else 3
    def spo2_(v): return 3 if v <= 91 else 2 if v <= 93 else 1 if v <= 95 else 0
    def temp_(v): return 3 if v <= 35 else 1 if v <= 36 else 0 if v <= 38 else 1 if v <= 39 else 2
    def sbp_(v): return 3 if v <= 90 else 2 if v <= 100 else 1 if v <= 110 else 0 if v <= 219 else 3
    def hr_(v): return 3 if v <= 40 else 1 if v <= 50 else 0 if v <= 90 else 1 if v <= 110 else 2 if v <= 130 else 3
    comps = [_b(vitals.get("resp_rate"), rr_), _b(vitals.get("spo2"), spo2_),
             _b(vitals.get("temperature"), temp_), _b(vitals.get("sbp"), sbp_),
             _b(vitals.get("heart_rate"), hr_),
             3 if (vitals.get("gcs", 15) or 15) < 15 else 0,
             2 if (vitals.get("fio2", 0.21) or 0.21) > 0.21 else 0]
    total = int(sum(comps))
    has_red = any(c == 3 for c in comps)
    risk = "high" if total >= 7 else ("medium" if total >= 5 else ("low-medium" if has_red else "low"))
    return total, risk
