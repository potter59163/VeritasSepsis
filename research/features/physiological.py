"""
Group A — physiological features.

For every hour h of an ICU stay and every physiological variable we summarise
the measured values inside the lookback window [h-W+1, h] as last / mean / max /
min. These describe the patient's *actual condition* and are the signal we WANT
the model to use, because true physiology transfers across hospitals.

This group must not carry missingness, or the A/B ablation leaks: XGBoost sends
NaN down a learned default branch, which IS a missingness indicator (PROJECT_CONTEXT
§9.3). So a window with no measurement falls back to the carried-forward value,
and the only NaNs left are the hours before a variable's first measurement in
the stay -- build_features.model_inputs() fills those from training-set medians.
Missingness is captured only by the observation-process features (group B).

Column naming convention:  phys__<variable>__<agg>
"""
from __future__ import annotations

import pandas as pd


def add_physio_features(grid: pd.DataFrame, window: int) -> pd.DataFrame:
    """
    Parameters
    ----------
    grid : long DataFrame on the FULL hour grid with columns
           [stay_id, hour, variable, value]  (value NaN where unmeasured).
    window : lookback length in hours.

    Returns
    -------
    Wide DataFrame indexed by (stay_id, hour) with phys__* columns.
    """
    g = grid.sort_values(["stay_id", "variable", "hour"]).copy()
    by = g.groupby(["stay_id", "variable"], sort=False)

    # last observed value carried forward (a.k.a. "current" physiology)
    g["last"] = by["value"].ffill()

    # rolling window stats over measured values (NaNs skipped by pandas); a
    # window with no measurement takes the carried-forward value, so a gap in
    # charting doesn't surface as a gap in the physiology
    roll = by["value"].rolling(window=window, min_periods=1)
    g["mean"] = roll.mean().reset_index(level=[0, 1], drop=True).fillna(g["last"])
    g["max"] = roll.max().reset_index(level=[0, 1], drop=True).fillna(g["last"])
    g["min"] = roll.min().reset_index(level=[0, 1], drop=True).fillna(g["last"])

    wide = g.pivot_table(
        index=["stay_id", "hour"],
        columns="variable",
        values=["last", "mean", "max", "min"],
    )
    # flatten ('last','heart_rate') -> 'phys__heart_rate__last'
    wide.columns = [f"phys__{var}__{agg}" for agg, var in wide.columns]
    return wide.sort_index()
