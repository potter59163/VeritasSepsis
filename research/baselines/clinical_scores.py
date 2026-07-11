"""
Rule-based clinical baselines: qSOFA and NEWS2.

These are the comparators the ML model must beat (CLAUDE.md §3 step 4, RQ1).
They are computed from the SAME vitals supplied to the model so the comparison
is apples-to-apples, and they are deterministic look-up tables — no training.

Sources: Sepsis-3 (Singer 2016) for qSOFA; Royal College of Physicians NEWS2
(2017) for the full aggregate table. See research/REFERENCE.md §2.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

import numpy as np
import pandas as pd


# ─────────────────────────────────────────────────────────────
# qSOFA — 3 criteria, 1 point each (range 0–3); >= 2 is positive
# ─────────────────────────────────────────────────────────────
def qsofa(resp_rate: Optional[float], sbp: Optional[float],
          gcs: Optional[float] = 15.0) -> tuple[int, bool]:
    score = 0
    if resp_rate is not None and resp_rate >= 22:
        score += 1
    if sbp is not None and sbp <= 100:
        score += 1
    if gcs is not None and gcs < 15:
        score += 1
    return score, score >= 2


# ─────────────────────────────────────────────────────────────
# NEWS2 — National Early Warning Score 2 (RCP 2017)
# Each parameter 0–3; aggregate bands: low 0–4, low-medium (single 3),
# medium 5–6, high >= 7.
# ─────────────────────────────────────────────────────────────
def _news2_resp_rate(rr: float) -> int:
    if rr <= 8: return 3
    if rr <= 11: return 1
    if rr <= 20: return 0
    if rr <= 24: return 2
    return 3


def _news2_spo2_scale1(spo2: float) -> int:
    if spo2 <= 91: return 3
    if spo2 <= 93: return 2
    if spo2 <= 95: return 1
    return 0


def _news2_temp(t: float) -> int:
    if t <= 35.0: return 3
    if t <= 36.0: return 1
    if t <= 38.0: return 0
    if t <= 39.0: return 1
    return 2


def _news2_sbp(sbp: float) -> int:
    if sbp <= 90: return 3
    if sbp <= 100: return 2
    if sbp <= 110: return 1
    if sbp <= 219: return 0
    return 3


def _news2_hr(hr: float) -> int:
    if hr <= 40: return 3
    if hr <= 50: return 1
    if hr <= 90: return 0
    if hr <= 110: return 1
    if hr <= 130: return 2
    return 3


@dataclass
class News2Result:
    total: int
    risk: str           # 'low' | 'low-medium' | 'medium' | 'high'
    components: dict


def news2(resp_rate: Optional[float] = None, spo2: Optional[float] = None,
          temperature: Optional[float] = None, sbp: Optional[float] = None,
          heart_rate: Optional[float] = None, gcs: Optional[float] = 15.0,
          on_supplemental_o2: bool = False) -> News2Result:
    """Aggregate NEWS2 from vitals. Uses SpO2 Scale 1 (the default scale)."""
    comp: dict[str, int] = {}
    if resp_rate is not None:    comp["resp_rate"] = _news2_resp_rate(resp_rate)
    if spo2 is not None:         comp["spo2"] = _news2_spo2_scale1(spo2)
    if on_supplemental_o2:       comp["supplemental_o2"] = 2
    if temperature is not None:  comp["temperature"] = _news2_temp(temperature)
    if sbp is not None:          comp["sbp"] = _news2_sbp(sbp)
    if heart_rate is not None:   comp["heart_rate"] = _news2_hr(heart_rate)
    # consciousness: ACVPU — anything other than Alert scores 3 (proxy: GCS < 15)
    if gcs is not None:          comp["consciousness"] = 3 if gcs < 15 else 0

    total = int(sum(comp.values()))
    has_red = any(v == 3 for v in comp.values())
    if total >= 7:
        risk = "high"
    elif total >= 5 or has_red:
        risk = "medium" if total >= 5 else "low-medium"
    else:
        risk = "low"
    return News2Result(total=total, risk=risk, components=comp)


# ─────────────────────────────────────────────────────────────
# Vectorised helpers for the research pipeline (lead-time analysis)
# Operate on a feature matrix using the carried-forward "last" values.
# ─────────────────────────────────────────────────────────────
def _last(df: pd.DataFrame, var: str) -> pd.Series:
    col = f"phys__{var}__last"
    return df[col] if col in df.columns else pd.Series(np.nan, index=df.index)


def gcs_last_series(dataset: str, df: pd.DataFrame) -> pd.Series:
    """Real GCS carry-forward for df's (stay_id, hour) rows.

    GCS is extracted and used for Sepsis-3/SOFA labeling (research/labeling/
    sepsis3.py) but is deliberately NOT in config.PHYSIO_VARS -- CLAUDE.md's
    committed physiological-feature list is vitals+labs only, so it never gets
    a phys__gcs__last column in the model's feature matrix. Without this,
    qsofa_series/news2_series silently lost their "altered mentation" /
    "consciousness" criterion on every single row (always NaN -> treated as
    normal), handicapping the very baselines we compare ourselves against.
    Reads hourly.csv directly instead, mirroring hourly_sofa()'s carry-forward.
    """
    from research import config as C

    assert df.index.is_unique, (
        "gcs_last_series requires a uniquely-indexed df to reconstruct positional "
        "alignment safely -- reset_index(drop=True) the caller's df first")
    hourly = pd.read_csv(C.ACTIVE_DATA_DIR / dataset / "hourly.csv")
    gcs = hourly.loc[hourly["variable"] == "gcs", ["stay_id", "hour", "value"]]
    key = df[["stay_id", "hour"]].reset_index(drop=True)
    merged = key.merge(gcs, on=["stay_id", "hour"], how="left")
    assert len(merged) == len(df), (
        "gcs merge changed row count -- duplicate (stay_id,hour) in hourly.csv?")
    merged["value"] = merged.groupby("stay_id")["value"].ffill()
    return pd.Series(merged["value"].to_numpy(), index=df.index)


def qsofa_series(df: pd.DataFrame, gcs: pd.Series | None = None) -> pd.Series:
    rr, sbp = _last(df, "resp_rate"), _last(df, "sbp")
    gcs = gcs if gcs is not None else _last(df, "gcs")
    score = ((rr >= 22).fillna(False).astype(int)
             + (sbp <= 100).fillna(False).astype(int)
             + (gcs < 15).fillna(False).astype(int))
    return score


def news2_series(df: pd.DataFrame, gcs: pd.Series | None = None) -> pd.Series:
    """Approximate NEWS2 total per row, vectorised over the feature matrix."""
    def binize(series, fn):
        return series.apply(lambda x: fn(x) if pd.notna(x) else 0)
    gcs = gcs if gcs is not None else _last(df, "gcs")
    total = (
        binize(_last(df, "resp_rate"), _news2_resp_rate)
        + binize(_last(df, "spo2"), _news2_spo2_scale1)
        + binize(_last(df, "temperature"), _news2_temp)
        + binize(_last(df, "sbp"), _news2_sbp)
        + binize(_last(df, "heart_rate"), _news2_hr)
        + gcs.apply(lambda g: 3 if pd.notna(g) and g < 15 else 0)
    )
    return total.astype(int)
