"""
Shared helpers for extract_mimic.py / extract_eicu.py.

Both real-data extractors need the same two operations: (1) bucket raw
timestamped measurements into the canonical hourly long format, and (2)
recognise antibiotic orders by drug name for Sepsis-3 suspected-infection
events. Keeping this in one place means both extractors clip/bucket
identically, which matters for the cross-hospital comparison to be fair.

Never paste row-level output from these functions into any LLM/chat context
(CLAUDE.md SS2.2) -- only aggregate counts/describes are safe to inspect.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from research import config as C


def bucket_hourly(df: pd.DataFrame, hour_col: str = "hour", value_col: str = "value") -> pd.DataFrame:
    """Collapse a long (stay_id, hour[float], value) frame to one row per
    (stay_id, integer hour): value = last chronological reading that hour,
    n_meas = count of readings that hour. Mirrors synthetic_generator's
    per-(stay,hour) semantics exactly (a single 'value' + a measurement count).
    """
    d = df[["stay_id", hour_col, value_col]].rename(columns={hour_col: "_h", value_col: "_v"})
    d = d[(d["_h"] >= 0) & d["_v"].notna()].copy()
    if d.empty:
        return pd.DataFrame(columns=["stay_id", "hour", "value", "n_meas"])
    d["hour"] = np.floor(d["_h"]).astype(int)
    d = d.sort_values(["stay_id", "_h"])
    g = d.groupby(["stay_id", "hour"], sort=False)
    out = g["_v"].last().rename("value").reset_index()
    out["n_meas"] = g.size().reset_index(drop=True)
    return out[["stay_id", "hour", "value", "n_meas"]]


def clip_physio(df: pd.DataFrame, variable: str) -> pd.DataFrame:
    """Clip a bucketed (stay_id, hour, value, n_meas) frame's values to the
    plausible physiological range for `variable` (data-entry error guard --
    the same clipping synthetic_generator applies to fabricated noise)."""
    lo, hi = C.PHYSIO_RANGES.get(variable, (-1e9, 1e9))
    df = df.copy()
    df["value"] = df["value"].clip(lo, hi)
    return df


def attribute_to_stay(events: pd.DataFrame, key: pd.DataFrame, time_col: str) -> pd.DataFrame:
    """Attach a canonical stay_id + admit-relative hour to hadm/patient-level
    events (labs, cultures, prescriptions) that don't carry a stay_id directly.

    events: must have subject_id, hadm_id, <time_col> (datetime).
    key: subject_id, hadm_id, stay_id, intime, outtime (one row per ICU stay).
    Keeps only events whose timestamp falls inside [intime, outtime] of the
    matched stay (a hadm_id can span >1 ICU stay; this assigns each event to
    the stay actually in progress at that time).
    """
    m = events.merge(key, on=["subject_id", "hadm_id"], how="inner")
    m = m[(m[time_col] >= m["intime"]) & (m[time_col] <= m["outtime"])].copy()
    m["hour"] = (m[time_col] - m["intime"]).dt.total_seconds() / 3600.0
    return m


# Antibiotic name substrings (lower-case) for Sepsis-3 suspected-infection
# events, following the standard MIT-LCP / PhysioNet-Challenge antibiotic list.
ANTIBIOTIC_KEYWORDS = [
    "vancomycin", "piperacillin", "tazobactam", "cefepime", "ceftriaxone",
    "cefazolin", "ceftazidime", "meropenem", "imipenem", "ertapenem",
    "ciprofloxacin", "levofloxacin", "moxifloxacin", "metronidazole",
    "azithromycin", "ampicillin", "amoxicillin", "gentamicin", "tobramycin",
    "amikacin", "linezolid", "daptomycin", "clindamycin", "doxycycline",
    "penicillin", "aztreonam", "colistin", "rifampin", "sulfamethoxazole",
    "trimethoprim", "nitrofurantoin", "erythromycin", "cephalexin",
    "cefoxitin", "oxacillin", "nafcillin",
]


def is_antibiotic(drug_names: pd.Series) -> pd.Series:
    pattern = "|".join(ANTIBIOTIC_KEYWORDS)
    return drug_names.str.lower().fillna("").str.contains(pattern, regex=True)


def write_canonical(outdir, stays: pd.DataFrame, hourly: pd.DataFrame, events: pd.DataFrame) -> None:
    outdir.mkdir(parents=True, exist_ok=True)
    stays.to_csv(outdir / "stays.csv", index=False)
    hourly.to_csv(outdir / "hourly.csv", index=False)
    events.to_csv(outdir / "events.csv", index=False)
