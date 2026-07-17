"""
One-off diagnostic: why do qSOFA/NEWS2 show AUROC < 0.5 on the real MIMIC
cross-hospital run? Computes AGGREGATE statistics only (means/medians/counts,
grouped by label) -- never prints a single row-level value.

Run yourself (touches real data): python -m research.validate.qsofa_diagnostic
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score

from research import config as C
from research.features.build_features import build_feature_matrix
from research.baselines.clinical_scores import qsofa_series, news2_series, gcs_last_series
from research.labeling.sepsis3 import hourly_sofa, suspected_infection_hour

_SOFA_VARS = ["spo2", "platelet", "bilirubin", "map", "gcs", "creatinine"]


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
    gcs = gcs_last_series(C.INTERNAL_DATASET, df)
    df["qsofa"] = qsofa_series(df, gcs=gcs)
    df["news2"] = news2_series(df, gcs=gcs)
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
    # for onset_hour=k, pre-onset rows kept are hour in [0, k-1]; label=1 covers
    # hour in [max(0,k-6), k-1]. When k<=6, max(0,k-6)=0, so EVERY pre-onset row
    # that stay contributes is label=1 -- it contributes zero label=0 rows.
    print(f"  fraction with onset_hour <= {C.PREDICTION_HORIZON_H} (contributes ONLY label=1 "
          f"rows, zero label=0 rows -- all its pre-onset hours fall inside the window): "
          f"{(onset <= C.PREDICTION_HORIZON_H).mean():.1%}")

    # correlation: hour-since-admission vs qsofa/news2, overall (sanity check
    # for "does critical illness at admission look different from later on")
    print(f"\ncorr(hour, qsofa) overall = {df['hour'].corr(df['qsofa']):+.3f}")
    print(f"corr(hour, news2) overall = {df['hour'].corr(df['news2']):+.3f}")

    stratified_check(df)
    sofa_readiness_check(C.INTERNAL_DATASET)
    sofa_readiness_by_variable(C.INTERNAL_DATASET)
    sofa_readiness_by_variable(C.EXTERNAL_DATASET)


def sofa_readiness_check(dataset: str):
    """Quantifies the sofa_ready gate in research/labeling/sepsis3.py: the
    first hour, per stay, where the SOFA reading is trustworthy given which
    components are currently contributing points (ready can flicker across
    a stay since it's conditional on the current subscore configuration, not
    a one-time milestone -- this reports the earliest such hour as a lower
    bound). Aggregate-only.
    """
    stays = pd.read_csv(C.ACTIVE_DATA_DIR / dataset / "stays.csv")
    hourly = pd.read_csv(C.ACTIVE_DATA_DIR / dataset / "hourly.csv")
    sofa = hourly_sofa(hourly, stays)
    ready = sofa.groupby("stay_id").apply(
        lambda g: g.loc[g["sofa_ready"], "hour"].min() if g["sofa_ready"].any() else np.nan,
        include_groups=False)
    print(f"\n=== sofa_ready_hour distribution ({dataset}, n={len(ready)} stays) ===")
    print(ready.describe(percentiles=[.1, .25, .5, .75, .9]).to_string())
    print(f"  never reaches a trustworthy SOFA reading at all: {ready.isna().mean():.1%}")


def sofa_readiness_by_variable(dataset: str):
    """Per-variable breakdown: what fraction of stays NEVER get a given
    variable measured at all, and how long does it typically take to get its
    first real reading? Context for interpreting sofa_ready -- a variable
    that's slow/rare to measure only matters when its subscore is actually
    nonzero (contributing to the SOFA total). Aggregate-only.
    """
    stays = pd.read_csv(C.ACTIVE_DATA_DIR / dataset / "stays.csv")
    hourly = pd.read_csv(C.ACTIVE_DATA_DIR / dataset / "hourly.csv")
    n_stays = stays["stay_id"].nunique()
    print(f"\n=== per-variable SOFA readiness ({dataset}, n={n_stays} stays) ===")
    for var in _SOFA_VARS:
        v = hourly[hourly["variable"] == var]
        first_hour = v.groupby("stay_id")["hour"].min()
        never = n_stays - len(first_hour)
        if len(first_hour):
            print(f"  {var:12s}  never measured: {never/n_stays:>6.1%}   "
                  f"first-measured-hour (when present): median={first_hour.median():>5.1f}  "
                  f"mean={first_hour.mean():>6.1f}  p90={first_hour.quantile(0.9):>5.1f}")
        else:
            print(f"  {var:12s}  never measured: {never/n_stays:>6.1%}   (never present at all in this dataset)")


def suspicion_coverage_check(dataset: str):
    """Fast (seconds, not minutes), aggregate-only check: what fraction of
    stays have a suspected-infection event (first antibiotic administration,
    per suspected_infection_hour()) at all? label_sepsis() sets onset=-1
    immediately for any stay without one, regardless of SOFA/sofa_ready --
    so if this coverage rate is tiny for a dataset, no amount of SOFA-gate
    tuning can raise its septic-stay count. Only reads stays.csv +
    events.csv (not the much larger hourly.csv).
    """
    stays = pd.read_csv(C.ACTIVE_DATA_DIR / dataset / "stays.csv")
    events = pd.read_csv(C.ACTIVE_DATA_DIR / dataset / "events.csv")
    n_stays = stays["stay_id"].nunique()
    susp = suspected_infection_hour(events)
    n_cult = events.loc[events["event_type"] == "culture", "stay_id"].nunique()
    n_abx = events.loc[events["event_type"] == "antibiotic", "stay_id"].nunique()
    print(f"\n=== suspected-infection coverage ({dataset}, n={n_stays} stays) ===")
    print(f"  stays with >=1 culture event:     {n_cult/n_stays:>6.1%}   "
          f"(context only -- no longer required for suspicion)")
    print(f"  stays with >=1 antibiotic event:  {n_abx/n_stays:>6.1%}")
    print(f"  stays with a suspected-infection hour (= first antibiotic): "
          f"{len(susp)/n_stays:>6.1%}")


def stratified_check(df: pd.DataFrame):
    """Does qsofa/news2 recover an above-chance AUROC once we remove septic
    stays whose onset is so early (<= PREDICTION_HORIZON_H) that EVERY
    pre-onset row they have is forced to label=1 -- i.e. stays that can only
    ever supply positive examples, never negative ones? If the full-data
    AUROC is driven by this population-composition artifact rather than a
    real qsofa/news2 failure, restricting to the "clean" subset (stays that
    can supply both classes) should push AUROC back above 0.5.
    Aggregate-only: AUROC/means/counts, never a row-level value.
    """
    stays = df.drop_duplicates("stay_id")[["stay_id", "sepsis", "onset_hour"]]
    early_onset_stays = set(stays.loc[(stays["sepsis"] == 1) &
                                       (stays["onset_hour"] <= C.PREDICTION_HORIZON_H), "stay_id"])
    print(f"\n=== stratified check: excluding {len(early_onset_stays)} septic stays with "
          f"onset_hour <= {C.PREDICTION_HORIZON_H} (structurally all-label=1, cannot supply "
          f"a pre-onset negative) ===")

    clean = df[~df["stay_id"].isin(early_onset_stays)]
    print(f"rows: full={len(df)}  clean={len(clean)}  removed={len(df) - len(clean)}")

    for name, d in [("FULL (as scored in cross_hospital.py)", df),
                    ("CLEAN (late-onset septic + all non-septic)", clean)]:
        y = d["label"].values
        multi = len(np.unique(y)) > 1
        auroc_q = roc_auc_score(y, d["qsofa"].values.astype(float)) if multi else float("nan")
        auroc_n2 = roc_auc_score(y, d["news2"].values.astype(float)) if multi else float("nan")
        print(f"  {name:42s}  n={len(d):>9}  qsofa AUROC={auroc_q:.3f}  news2 AUROC={auroc_n2:.3f}")

    describe_by_label(clean, "CLEAN rows only (late-onset septic + all non-septic)")


if __name__ == "__main__":
    import sys
    if "--suspicion-only" in sys.argv:
        # seconds, not minutes -- only reads stays.csv + events.csv
        suspicion_coverage_check(C.INTERNAL_DATASET)
        suspicion_coverage_check(C.EXTERNAL_DATASET)
    else:
        run()
