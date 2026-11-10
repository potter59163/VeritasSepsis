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

META_COLS = ["stay_id", "patient_id", "hour", "dataset", "hospital_id",
             "sepsis", "onset_hour", "los_hours", "label"]


def _load(dataset: str):
    ddir = C.ACTIVE_DATA_DIR / dataset
    stays = pd.read_csv(ddir / "stays.csv")
    if "patient_id" not in stays:
        # extracted before patient_id existed: each stay counts as its own
        # patient, so a readmitted patient can straddle train/test -- re-extract
        print(f"[features] {dataset}: stays.csv has no patient_id -- falling back to "
              f"stay_id; re-run the extractor to split by patient")
        stays["patient_id"] = stays["stay_id"]
    hourly = pd.read_csv(ddir / "hourly.csv")
    return stays, hourly


def _full_grid(stays: pd.DataFrame, hourly: pd.DataFrame, variables: list[str]) -> pd.DataFrame:
    """Dense (stay, hour, variable) grid with measured value/n_meas merged in,
    for the stays passed in (a full cohort or one batch of it)."""
    los = stays.set_index("stay_id")["los_hours"]
    sid = np.repeat(los.index.values, los.values)
    hour = np.concatenate([np.arange(n) for n in los.values])
    base = pd.DataFrame({"stay_id": sid, "hour": hour})
    grid = base.merge(pd.DataFrame({"variable": variables}), how="cross")

    h = hourly[hourly["variable"].isin(variables)][["stay_id", "hour", "variable", "value", "n_meas"]]
    grid = grid.merge(h, on=["stay_id", "hour", "variable"], how="left")
    grid["n_meas"] = grid["n_meas"].fillna(0).astype(int)
    return grid


def _feature_batch(stays_batch: pd.DataFrame, hourly: pd.DataFrame,
                   variables: list[str], lookback: int) -> pd.DataFrame:
    """Build the labeled feature rows for ONE batch of stays."""
    batch_ids = set(stays_batch["stay_id"])
    hourly_batch = hourly[hourly["stay_id"].isin(batch_ids)]

    grid = _full_grid(stays_batch, hourly_batch, variables)
    phys = add_physio_features(grid, window=lookback)
    obs = add_obs_features(grid, window=lookback)
    feats = phys.join(obs, how="outer").reset_index()

    meta = stays_batch[["stay_id", "patient_id", "dataset", "hospital_id",
                        "sepsis", "onset_hour", "los_hours"]]
    df = feats.merge(meta, on="stay_id", how="left")

    # per-hour label + drop at/after onset for septic stays
    time_to_onset = df["onset_hour"] - df["hour"]
    df["label"] = ((df["sepsis"] == 1) &
                   (time_to_onset > 0) &
                   (time_to_onset <= C.PREDICTION_HORIZON_H)).astype(int)
    post_onset = (df["sepsis"] == 1) & (df["hour"] >= df["onset_hour"])
    return df[~post_onset]


def build_feature_matrix(dataset: str, lookback: int = C.LOOKBACK_HOURS,
                         variables: list[str] | None = None,
                         batch_stays: int = C.FEATURE_BATCH_STAYS) -> pd.DataFrame:
    """
    Processes `batch_stays` stays at a time (dense per-hour grid -> pivot ->
    label) instead of the whole cohort at once, so peak memory stays bounded
    regardless of dataset size (full eICU's ~180k stays, with long average
    LOS, produced a dense grid too large to pivot in one shot -- see
    run_real_pipeline history). Output is identical to processing everything
    in a single batch; only row order can differ, which nothing downstream
    (stay_id-grouped train/test split, aggregate metrics) depends on.
    """
    variables = variables or C.PHYSIO_VARS
    stays, hourly = _load(dataset)

    stay_ids = stays["stay_id"].to_numpy()
    n_batches = max(1, -(-len(stay_ids) // batch_stays))  # ceil division
    batches = np.array_split(stay_ids, n_batches)

    parts = []
    for batch_ids in batches:
        stays_batch = stays[stays["stay_id"].isin(set(batch_ids))]
        parts.append(_feature_batch(stays_batch, hourly, variables, lookback))
    df = pd.concat(parts, ignore_index=True)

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


def model_inputs(df: pd.DataFrame, meta: dict) -> pd.DataFrame:
    """The matrix a trained model actually sees: its feature columns, with the
    phys__* gaps (hours before a variable's first measurement in the stay)
    filled from the training-set medians stored in its meta. Training and every
    scoring call go through here, so the physiology arm never sees a NaN; the
    product backend fills a blank input with the same medians."""
    fill = {c: v for c, v in meta.get("imputation_medians", {}).items() if c.startswith("phys__")}
    return df[meta["feature_names"]].fillna(fill)


def imputed_fraction(df: pd.DataFrame) -> dict:
    """Share of rows per physiological variable that model_inputs() fills with
    the training median. Report it: a tree can still single out that exact fill
    value, so this is the residual missingness leak (PROJECT_CONTEXT §9.3)."""
    return {c.split("__")[1]: float(df[c].isna().mean())
            for c in df.columns if c.startswith("phys__") and c.endswith("__last")}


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
