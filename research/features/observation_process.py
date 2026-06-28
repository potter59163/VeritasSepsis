"""
Group B — observation-process features (the project's core thesis).

These describe HOW the patient was measured, not their physiology:

  count    : number of measurements of the variable within the lookback window
             (measurement frequency)
  interval : hours since the variable was last measured, capped
             (measurement timing / recency)
  missing  : 1 if the variable was NOT measured this hour, else 0
             (missingness)

A model leaning on these can be very accurate in one hospital — sicker patients
get measured more — yet fail across hospitals whose charting cultures differ.
Quantifying that failure (RQ4) is the whole point of VeritasSepsis.

Column naming convention:  obs__<variable>__<kind>
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from research import config as C


def add_obs_features(grid: pd.DataFrame, window: int,
                     interval_cap: int = C.OBS_INTERVAL_CAP) -> pd.DataFrame:
    """
    Parameters
    ----------
    grid : long DataFrame on the FULL hour grid with columns
           [stay_id, hour, variable, value, n_meas]
           (value NaN and n_meas 0 where unmeasured).
    window : lookback length in hours.

    Returns
    -------
    Wide DataFrame indexed by (stay_id, hour) with obs__* columns.
    """
    g = grid.sort_values(["stay_id", "variable", "hour"]).copy()
    g["measured"] = g["value"].notna()
    by = g.groupby(["stay_id", "variable"], sort=False)

    # frequency: measurements in the lookback window
    g["count"] = (
        by["n_meas"].rolling(window=window, min_periods=1).sum()
        .reset_index(level=[0, 1], drop=True)
    )

    # missingness: not measured this hour
    g["missing"] = (~g["measured"]).astype("int8")

    # timing: hours since last measurement (carry the last measured hour forward)
    last_hour = g["hour"].where(g["measured"])
    last_hour = last_hour.groupby([g["stay_id"], g["variable"]]).ffill()
    g["interval"] = (g["hour"] - last_hour).clip(upper=interval_cap)
    # never measured yet -> treat as maximally stale
    g["interval"] = g["interval"].fillna(interval_cap)

    wide = g.pivot_table(
        index=["stay_id", "hour"],
        columns="variable",
        values=["count", "interval", "missing"],
    )
    wide.columns = [f"obs__{var}__{kind}" for kind, var in wide.columns]
    return wide.sort_index()
