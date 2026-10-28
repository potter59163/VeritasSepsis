"""
Sepsis-3 labeling — SOFA score, suspected infection, and onset time.

Implements the operational definition committed in CLAUDE.md §1.4 with the exact
thresholds from research/REFERENCE.md §1 (Singer 2016 / MIT-LCP / PhysioNet 2019).

This module operates on the canonical hourly intermediate
([stay_id, hour, variable, value]) + the events table ([stay_id, hour,
event_type]). It is the REAL-DATA label generator; for the synthetic cohorts the
generator already provides a ground-truth onset, so here we (a) provide the
real-data path and (b) validate our SOFA/onset logic against that ground truth.

Simplifications for the synthetic/demo path (documented, not hidden):
  • Respiration uses SpO2/FiO2 as a PaO2/FiO2 surrogate and is CAPPED AT 2
    because no mechanical-ventilation flag is generated (REFERENCE.md §1.1).
    S/F is only scored for SpO2 <= config.SF_MAX_VALID_SPO2 (97%); above that
    the reading scores 0, otherwise room air alone would score 1 for everyone.
  • Cardiovascular uses MAP only (no vasopressor stream) → max subscore 1.
  • Renal uses creatinine only (no urine output).
These caps are conservative; they only make labeling HARDER, never leak signal.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from research import config as C


# ─────────────────────────────────────────────────────────────
# SOFA sub-scores (each 0–4) — vectorised over a pandas Series
# ─────────────────────────────────────────────────────────────
def sofa_respiration(spo2: pd.Series, fio2: pd.Series, ventilated: pd.Series | None = None) -> pd.Series:
    # SpO2/FiO2 surrogate for PaO2/FiO2 -- only where SpO2 is low enough for S/F
    # to mean anything (config.SF_MAX_VALID_SPO2); higher readings score 0
    sf = (spo2 / fio2.replace(0, np.nan)).where(spo2 <= C.SF_MAX_VALID_SPO2)
    score = pd.Series(0, index=spo2.index, dtype="float")
    score = score.mask(sf < 512, 1)
    score = score.mask(sf < 357, 2)
    if ventilated is not None:
        score = score.mask((sf < 214) & ventilated, 3)
        score = score.mask((sf < 89) & ventilated, 4)
    return score.fillna(0)


def sofa_coagulation(platelet: pd.Series) -> pd.Series:
    s = pd.Series(0, index=platelet.index, dtype="float")
    s = s.mask(platelet < 150, 1)
    s = s.mask(platelet < 100, 2)
    s = s.mask(platelet < 50, 3)
    s = s.mask(platelet < 20, 4)
    return s


def sofa_liver(bilirubin: pd.Series) -> pd.Series:
    s = pd.Series(0, index=bilirubin.index, dtype="float")
    s = s.mask(bilirubin >= 1.2, 1)
    s = s.mask(bilirubin >= 2.0, 2)
    s = s.mask(bilirubin >= 6.0, 3)
    s = s.mask(bilirubin >= 12.0, 4)
    return s


def sofa_cardiovascular(mean_bp: pd.Series, vasopressor: pd.Series | None = None) -> pd.Series:
    s = pd.Series(0, index=mean_bp.index, dtype="float")
    s = s.mask(mean_bp < 70, 1)
    if vasopressor is not None:                  # any vasopressor -> >=2 (MIT-LCP simplification)
        s = s.mask(vasopressor > 0, 2)
    return s


def sofa_cns(gcs: pd.Series) -> pd.Series:
    s = pd.Series(0, index=gcs.index, dtype="float")
    s = s.mask(gcs <= 14, 1)
    s = s.mask(gcs <= 12, 2)
    s = s.mask(gcs <= 9, 3)
    s = s.mask(gcs < 6, 4)
    return s


def sofa_renal(creatinine: pd.Series, urine_output: pd.Series | None = None) -> pd.Series:
    s = pd.Series(0, index=creatinine.index, dtype="float")
    s = s.mask(creatinine >= 1.2, 1)
    s = s.mask(creatinine >= 2.0, 2)
    s = s.mask(creatinine >= 3.5, 3)
    s = s.mask(creatinine >= 5.0, 4)
    return s


# ─────────────────────────────────────────────────────────────
# Hourly SOFA per stay (carry-forward; default to normal/0)
# ─────────────────────────────────────────────────────────────
# SOFA components eligible to gate ONSET DETECTION on genuine (not defaulted)
# measurement. Deliberately excludes fio2 (absent documentation, "room air"
# is usually just true, not a missingness artifact) AND bilirubin: real-data
# measurement showed bilirubin is never drawn at all for ~49% of stays in
# BOTH MIMIC and eICU -- vs 0.1-12% for every other component -- and takes
# 2-5x longer to first result than the others when it is drawn (it's
# typically only ordered for a specific hepatic concern, not a routine
# admission lab like creatinine/platelet). Requiring it unconditionally
# gated out roughly half of all stays for a reason unrelated to the artifact
# this gate targets.
SOFA_READY_VARS = ["spo2", "platelet", "map", "gcs", "creatinine"]

# Even excluding bilirubin, requiring ALL 5 remaining vars measured still
# collapsed eICU's septic-stay count (its labs take ~2x longer to first
# result than MIMIC's -- a real cross-hospital charting-culture difference,
# not a bug). A per-component gate (only require the SPECIFIC subscore
# that's currently nonzero to be real) was tried and discarded: at the exact
# hour a subscore first turns nonzero from a real reading, it's already
# "measured" by definition, so that gate never actually delays anything --
# verified empirically to collapse back to the *no-gate* onset-timing error
# (17h/15h vs the ~6-7h the blanket gate achieves). The blanket gate's real
# value isn't blocking the crossing hour itself -- it's delaying onset until
# broad real-data coverage exists, so the 6h PRE-onset prediction window
# itself (what qSOFA/NEWS2 and the ML models' lookback features both read)
# is populated with genuine measurements, not defaults. A majority threshold
# preserves that property while tolerating exactly one slow-to-report
# variable, rather than requiring all 5 in lockstep.
SOFA_READY_MIN_MEASURED = 4


def hourly_sofa(hourly: pd.DataFrame, stays: pd.DataFrame) -> pd.DataFrame:
    """Returns a dense [stay_id, hour, sofa, sofa_ready] frame.

    sofa_ready[stay,hour] is True once at least SOFA_READY_MIN_MEASURED of
    the SOFA_READY_VARS components have been measured at least once by that
    hour (real value, not the "normal" default below). Before a component's
    first real reading, defaulting it to normal can make an already-sick
    admission look artificially healthy at hour 0 -- then the moment real
    labs first result (lab turnaround, not physiological change), SOFA can
    jump past the threshold and get mistaken for genuine deterioration.
    label_sepsis() only accepts onset candidates where sofa_ready is True, so
    a lab-availability artifact can't masquerade as sepsis onset, while one
    slow-to-report variable (a real cross-hospital charting difference, not
    an error) doesn't block detection entirely.
    """
    needed = ["spo2", "fio2", "platelet", "bilirubin", "map", "gcs", "creatinine"]
    wide = (hourly[hourly["variable"].isin(needed)]
            .pivot_table(index=["stay_id", "hour"], columns="variable", values="value"))

    # dense hour grid per stay, carry forward last observed value within stay
    los = stays.set_index("stay_id")["los_hours"]
    sid = np.repeat(los.index.values, los.values)
    hour = np.concatenate([np.arange(n) for n in los.values])
    grid = pd.DataFrame({"stay_id": sid, "hour": hour}).set_index(["stay_id", "hour"])
    wide = grid.join(wide)
    wide = wide.groupby(level="stay_id").ffill()

    # capture "measured at least once by this hour" BEFORE defaulting fills
    # the still-missing entries with a "normal" placeholder.
    n_measured = pd.Series(0, index=wide.index)
    for col in SOFA_READY_VARS:
        measured = wide[col].notna() if col in wide else pd.Series(False, index=wide.index)
        n_measured = n_measured + measured.astype(int)
    ready = n_measured >= SOFA_READY_MIN_MEASURED

    # physiological defaults (normal) when never measured
    defaults = {"spo2": 98, "fio2": 0.21, "platelet": 250, "bilirubin": 0.7,
                "map": 90, "gcs": 15, "creatinine": 0.9}
    for col, d in defaults.items():
        if col not in wide:
            wide[col] = d
        wide[col] = wide[col].fillna(d)

    sofa = (sofa_respiration(wide["spo2"], wide["fio2"])
            + sofa_coagulation(wide["platelet"])
            + sofa_liver(wide["bilirubin"])
            + sofa_cardiovascular(wide["map"])
            + sofa_cns(wide["gcs"])
            + sofa_renal(wide["creatinine"]))
    out = sofa.rename("sofa").reset_index()
    out["sofa_ready"] = ready.values
    return out


# ─────────────────────────────────────────────────────────────
# Suspected infection + onset
# ─────────────────────────────────────────────────────────────
def suspected_infection_hour(events: pd.DataFrame) -> pd.Series:
    """Earliest suspected-infection hour per stay: first antibiotic
    administration.

    Not the standard MIT-LCP culture+antibiotic pairing -- eICU-CRD's
    microbiology table (microLab) covers only ~1.5% of stays (a genuine,
    documented eICU limitation: microbiology reporting varied a lot across
    the 200+ contributing hospitals; verified via
    research/data/check_microlab_coverage.py that this is a source-data
    sparsity issue, not an extraction bug -- 100% of microLab rows matched a
    real stay). Requiring culture pairing made eICU's septic-stay count
    statistical noise regardless of any SOFA-side fix. Antibiotic-only is
    applied identically to MIMIC too, so the two hospitals stay comparable
    under one consistent definition rather than an asymmetric one.
    Returns Series indexed by stay_id (hour of first antibiotic); missing if
    the stay never received one.
    """
    abx = events.loc[events.event_type == "antibiotic"]
    return abx.groupby("stay_id")["hour"].min().rename("suspicion_hour")


def label_sepsis(hourly: pd.DataFrame, events: pd.DataFrame, stays: pd.DataFrame) -> pd.DataFrame:
    """Compute Sepsis-3 onset per stay (real-data path).

    Onset = earliest hour where total SOFA >= SOFA_DELTA_THRESHOLD (baseline 0)
    within [-SUSPICION_LOOKBACK_H, +SUSPICION_LOOKAHEAD_H] of suspected
    infection (first antibiotic, see suspected_infection_hour()) AND
    sofa_ready is True (see hourly_sofa()). Without the sofa_ready gate, a
    stay whose labs simply hadn't resulted yet at admission could look
    artificially healthy, then "cross" the threshold the moment the first
    real labs arrive -- mistaking lab turnaround time for genuine
    organ-dysfunction onset.
    Returns [stay_id, predicted_sepsis, predicted_onset_hour].
    """
    sofa = hourly_sofa(hourly, stays)
    susp = suspected_infection_hour(events)

    rows = []
    for sid, g in sofa.groupby("stay_id"):
        s_hour = susp.get(sid, np.nan)
        onset = -1
        if not np.isnan(s_hour):
            lo, hi = s_hour - C.SUSPICION_LOOKBACK_H, s_hour + C.SUSPICION_LOOKAHEAD_H
            cand = g[(g.hour >= lo) & (g.hour <= hi) & (g.sofa >= C.SOFA_DELTA_THRESHOLD)
                     & g.sofa_ready]
            if len(cand):
                onset = int(cand.hour.min())
        rows.append({"stay_id": sid, "predicted_sepsis": int(onset >= 0),
                     "predicted_onset_hour": onset})
    return pd.DataFrame(rows)


def _validate():
    """Sanity-check the labeler against the synthetic ground-truth onset."""
    for ds in (C.INTERNAL_DATASET, C.EXTERNAL_DATASET):
        ddir = C.GENERATED_DIR / ds
        stays = pd.read_csv(ddir / "stays.csv")
        hourly = pd.read_csv(ddir / "hourly.csv")
        events = pd.read_csv(ddir / "events.csv")
        pred = label_sepsis(hourly, events, stays)
        m = stays.merge(pred, on="stay_id")
        tp = ((m.sepsis == 1) & (m.predicted_sepsis == 1)).sum()
        fn = ((m.sepsis == 1) & (m.predicted_sepsis == 0)).sum()
        fp = ((m.sepsis == 0) & (m.predicted_sepsis == 1)).sum()
        recall = tp / max(1, tp + fn)
        sep = m[(m.sepsis == 1) & (m.predicted_sepsis == 1)]
        onset_err = (sep.predicted_onset_hour - sep.onset_hour).abs().median()
        print(f"{ds}: recall(septic)={recall:.2f}  TP={tp} FN={fn} FP={fp}  "
              f"median|onset_err|={onset_err:.1f}h")


if __name__ == "__main__":
    _validate()
