"""
Feature-matrix builder — turns the canonical hourly tables into a model-ready
matrix with the three ablation feature sets (A / B / A+B) and per-hour labels.

A row = one (stay, hour). The label answers: "will Sepsis-3 onset occur within
the next PREDICTION_HORIZON_H hours?" (fixed 6h, CLAUDE.md §1.4).

  label = 1  if   0 < (onset_hour - hour) <= PREDICTION_HORIZON_H
  label = 0  otherwise
Rows at/after onset are dropped (we only score the pre-onset prediction task).

The three feature sets are selected by column-name prefix:
  A_physio     -> phys__*        (true condition)
  B_obs        -> obs__*         (measurement process — the "cheat")
  AB_combined  -> phys__* + obs__*
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from research import config as C
from research.features.physiological import add_physio_features
from research.features.observation_process import add_obs_features

META_COLS = ["stay_id", "hour", "dataset", "hospital_id",
             "sepsis", "onset_hour", "los_hours", "label"]


def _load(dataset: str):
    ddir = C.ACTIVE_DATA_DIR / dataset
    stays = pd.read_csv(ddir / "stays.csv")
    hourly = pd.read_csv(ddir / "hourly.csv")
    return stays, hourly


def _full_grid(stays: pd.DataFrame, hourly: pd.DataFrame, variables: list[str]) -> pd.DataFrame:
    """Dense (stay, hour, variable) grid with measured value/n_meas merged in."""
    los = stays.set_index("stay_id")["los_hours"]
    sid = np.repeat(los.index.values, los.values)
    hour = np.concatenate([np.arange(n) for n in los.values])
    base = pd.DataFrame({"stay_id": sid, "hour": hour})
    grid = base.merge(pd.DataFrame({"variable": variables}), how="cross")

    h = hourly[hourly["variable"].isin(variables)][["stay_id", "hour", "variable", "value", "n_meas"]]
    grid = grid.merge(h, on=["stay_id", "hour", "variable"], how="left")
    grid["n_meas"] = grid["n_meas"].fillna(0).astype(int)
    return grid


def build_feature_matrix(dataset: str, lookback: int = C.LOOKBACK_HOURS,
                         variables: list[str] | None = None) -> pd.DataFrame:
    variables = variables or C.PHYSIO_VARS
    stays, hourly = _load(dataset)
    grid = _full_grid(stays, hourly, variables)

    phys = add_physio_features(grid, window=lookback)
    obs = add_obs_features(grid, window=lookback)
    feats = phys.join(obs, how="outer").reset_index()

    meta = stays[["stay_id", "dataset", "hospital_id", "sepsis", "onset_hour", "los_hours"]]
    df = feats.merge(meta, on="stay_id", how="left")

    # per-hour label + drop at/after onset for septic stays
    time_to_onset = df["onset_hour"] - df["hour"]
    df["label"] = ((df["sepsis"] == 1) &
                   (time_to_onset > 0) &
                   (time_to_onset <= C.PREDICTION_HORIZON_H)).astype(int)
    post_onset = (df["sepsis"] == 1) & (df["hour"] >= df["onset_hour"])
    df = df[~post_onset].reset_index(drop=True)

    feat_cols = [c for c in df.columns if c.startswith(("phys__", "obs__"))]
    return df[META_COLS + sorted(feat_cols)]


def get_feature_columns(df: pd.DataFrame, feature_set: str) -> list[str]:
    phys = [c for c in df.columns if c.startswith("phys__")]
    obs = [c for c in df.columns if c.startswith("obs__")]
    if feature_set == "A_physio":
        return phys
    if feature_set == "B_obs":
        return obs
    if feature_set == "AB_combined":
        return phys + obs
    raise ValueError(f"unknown feature_set {feature_set!r}; use one of {C.FEATURE_SETS}")


def _main():
    for ds in (C.INTERNAL_DATASET, C.EXTERNAL_DATASET):
        df = build_feature_matrix(ds)
        prev = df["label"].mean()
        # quick leakage sanity check: does raw measurement frequency track the label?
        obs_count_cols = [c for c in df.columns if c.startswith("obs__") and c.endswith("__count")]
        corr = df[obs_count_cols].mean(axis=1).corr(df["label"])
        print(f"{ds}: rows={len(df):>7}  features={sum(c.startswith(('phys__','obs__')) for c in df.columns)}"
              f"  label_prev={prev:.4f}  mean(obs_count)~label corr={corr:+.3f}")


if __name__ == "__main__":
    _main()
