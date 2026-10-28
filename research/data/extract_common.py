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
    # sort by (stay, fractional-hour, value): "last" of the hour, and when two
    # readings share the EXACT same timestamp (e.g. arterial + cuff BP charted
    # the same minute) break the tie by the larger value. Deterministic and
    # order-independent -> the result never depends on row/chunk ordering.
    d = d.sort_values(["stay_id", "_h", "_v"])
    g = d.groupby(["stay_id", "hour"], sort=False)
    out = g["_v"].last().rename("value").reset_index()
    out["n_meas"] = g.size().reset_index(drop=True)
    return out[["stay_id", "hour", "value", "n_meas"]]


def read_chunks(path, usecols, chunksize: int, parse_dates=None):
    """Iterate a (possibly multi-GB) csv.gz in row chunks. Lets the full-data
    extractors filter each chunk down to the handful of itemids/columns they
    keep before anything is held in memory -- the whole file is never loaded."""
    return pd.read_csv(path, usecols=usecols, chunksize=chunksize, parse_dates=parse_dates)


def hour_partial(df: pd.DataFrame, stay_col: str, frac_col: str, value_col: str):
    """Bucket ONE chunk to per-(stay, integer hour): keep the last reading of
    the hour (by fractional-hour order) + a count, and RETAIN the fractional
    hour (`_ord`) so partials from different chunks can be merged correctly.
    Returns None if the chunk contributes nothing.

    Together with combine_hour_partials this reproduces bucket_hourly exactly,
    but streaming so a huge source table never has to be materialised whole.
    """
    d = df[[stay_col, frac_col, value_col]].dropna()
    d = d[d[frac_col] >= 0]
    if d.empty:
        return None
    # sort by (fractional-hour, value) so the retained per-(stay,hour) reading is
    # the last of the hour, ties broken by larger value -- identical rule to
    # bucket_hourly, so streaming matches whole-file regardless of chunking.
    # NB: the integer hour bucket uses a private name so it never collides with
    # frac_col (which is itself often called "hour") -- otherwise the floored
    # bucket would overwrite the fractional hour before it is read into `_ord`.
    d = d.sort_values([frac_col, value_col])
    d = d.assign(_bucket=np.floor(d[frac_col]).astype(int))
    g = d.groupby([stay_col, "_bucket"], sort=False)
    out = g.agg(_ord=(frac_col, "last"), value=(value_col, "last"),
                n=(value_col, "size")).reset_index()
    return out.rename(columns={"_bucket": "hour"})


def combine_hour_partials(parts, stay_col: str = "stay_id") -> pd.DataFrame:
    """Merge per-chunk hour_partial() frames into the final one-row-per-
    (stay, hour) table: value = last reading across ALL chunks (by fractional
    hour), n_meas = summed count. Equivalent to bucket_hourly on the full table.
    """
    parts = [p for p in parts if p is not None and len(p)]
    if not parts:
        return pd.DataFrame(columns=[stay_col, "hour", "value", "n_meas"])
    # same tie-break as bucket_hourly: pick the value at the globally-latest
    # fractional hour, larger value winning an exact-timestamp tie; sum counts.
    allp = pd.concat(parts, ignore_index=True).sort_values(["_ord", "value"])
    g = allp.groupby([stay_col, "hour"], sort=False)
    out = g.agg(value=("value", "last"), n_meas=("n", "sum")).reset_index()
    return out[[stay_col, "hour", "value", "n_meas"]]


def clip_physio(df: pd.DataFrame, variable: str) -> pd.DataFrame:
    """Clip a bucketed (stay_id, hour, value, n_meas) frame's values to the
    plausible physiological range for `variable` (data-entry error guard --
    the same clipping synthetic_generator applies to fabricated noise)."""
    lo, hi = C.PHYSIO_RANGES.get(variable, (-1e9, 1e9))
    df = df.copy()
    df["value"] = df["value"].clip(lo, hi)
    return df


def fio2_fraction(values: pd.Series) -> pd.Series:
    """Normalise charted FiO2 to a 0.21-1.0 fraction, per raw reading.

    Charting mixes units, so this follows MIT-LCP mimic-code's FiO2 cleaning:
    (0.2, 1] is already a fraction, [20, 100] is a percentage, and (1, 20) is
    almost always an O2 flow in L/min typed into the FiO2 field -> NaN (as is
    anything else, e.g. eICU's -1 "not recorded"). Dividing every value by 100
    would turn a charted 0.5 into 0.005, which then clips to room air.
    Applied identically by both extractors.
    """
    v = pd.to_numeric(values, errors="coerce")
    frac = v.where((v > 0.2) & (v <= 1.0))
    pct = (v / 100.0).where((v >= 20) & (v <= 100))
    return frac.fillna(pct).clip(0.21, 1.0)


def csv_columns(path) -> list[str]:
    """Column names of a csv(.gz) -- reads the header line only, no rows. Lets an
    extractor use an optional column only when the export actually has it
    (e.g. bq_export.py output from before a column was added to its query)."""
    return list(pd.read_csv(path, nrows=0).columns)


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
