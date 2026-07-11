"""
One-off diagnostic: why do qSOFA/NEWS2 show AUROC < 0.5 on the real MIMIC
cross-hospital run? Computes AGGREGATE statistics only (means/medians/counts,
grouped by label) -- never prints a single row-level value.

Run yourself (touches real data): python -m research.validate.qsofa_diagnostic
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from research import config as C
from research.features.build_features import build_feature_matrix
from research.baselines.clinical_scores import qsofa_series, news2_series


def describe_by_label(df: pd.DataFrame, name: str):
    print(f"\n=== {name}: grouped by label ===")
    for lbl, g in df.groupby("label"):
        print(f"  label={lbl}  n={len(g):>8}  "
              f"qsofa mean={g['qsofa'].mean():.3f} median={g['qsofa'].median():.1f}  "
              f"news2 mean={g['news2'].mean():.3f} median={g['news2'].median():.1f}  "
              f"hour mean={g['hour'].mean():.1f} median={g['hour'].median():.1f}  "
              f"time_to_onset mean={g['time_to_onset'].mean():.2f}")


def run():
    df = build_feature_matrix(C.INTERNAL_DATASET)
    df["qsofa"] = qsofa_series(df)
    df["news2"] = news2_series(df)
    df["time_to_onset"] = df["onset_hour"] - df["hour"]

    describe_by_label(df, "ALL rows (label=1 means 0<time_to_onset<=6)")

    # among septic stays only, how do label=0 rows (>6h before onset) compare
    # to label=1 rows (<=6h before onset)?
    sep = df[df["sepsis"] == 1]
    describe_by_label(sep, "SEPTIC stays only")

    # does qsofa/news2 trend as time_to_onset shrinks from 6 -> 1, within the
    # label=1 window itself?
    print("\n=== within the 6h pre-onset window: score vs. hours-to-onset ===")
    win = sep[(sep["time_to_onset"] > 0) & (sep["time_to_onset"] <= 6)]
    trend = win.groupby(win["time_to_onset"].round().astype(int)).agg(
        n=("qsofa", "size"), qsofa_mean=("qsofa", "mean"), news2_mean=("news2", "mean"))
    print(trend.sort_index(ascending=False).to_string())

    # distribution of onset_hour itself (stay-level), full scale
    stays = df.drop_duplicates("stay_id")
    onset = stays.loc[stays["sepsis"] == 1, "onset_hour"]
    print(f"\n=== onset_hour distribution (septic stays, n={len(onset)}) ===")
    print(onset.describe(percentiles=[.1, .25, .5, .75, .9]).to_string())
    print(f"  fraction with onset_hour < 6 (can NEVER contribute a label=1 row): "
          f"{(onset < 6).mean():.1%}")

    # correlation: hour-since-admission vs qsofa/news2, overall (sanity check
    # for "does critical illness at admission look different from later on")
    print(f"\ncorr(hour, qsofa) overall = {df['hour'].corr(df['qsofa']):+.3f}")
    print(f"corr(hour, news2) overall = {df['hour'].corr(df['news2']):+.3f}")


if __name__ == "__main__":
    run()
