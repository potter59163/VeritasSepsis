"""
VeritasSepsis — synthetic ICU cohort generator.

WHY THIS EXISTS
---------------
The whole project rests on one mechanism: a sepsis model can become accurate
by exploiting HOW OFTEN a patient is measured (an artefact of the hospital's
charting culture) instead of the patient's true physiology. That shortcut is
strong inside one hospital but collapses across hospitals.

To demonstrate this *before* we have credentialed MIMIC-IV / eICU access — and
to keep the shipped product 100% free of real patient data (CLAUDE.md §2.2) —
this generator fabricates two ICU cohorts that bake the mechanism in on purpose:

  • PHYSIOLOGY (group A signal)
        Septic patients deteriorate in the hours before onset (HR/RR/lactate up,
        BP/SpO2/platelets down). This trajectory is the SAME across hospitals,
        so a physiology-only model transfers well.

  • OBSERVATION PROCESS (group B signal — the "cheat")
        As a patient trends toward sepsis, clinicians measure them MORE often.
        Measurement frequency therefore leaks the outcome. CRUCIALLY the strength
        of this "frequency ramp" differs per hospital:
            - MIMIC (internal, single site)  -> strong & consistent ramp
            - eICU  (external, 200+ sites)   -> ramp varies / often absent,
                                                different baseline charting rates
        So a model that learned "measured a lot => sepsis" on MIMIC mispredicts
        and miscalibrates on eICU.

OUTPUT CONTRACT (the canonical intermediate the rest of the pipeline consumes;
real-data extraction will later produce the exact same three tables):

  stays.csv    one row per ICU stay
               [stay_id, patient_id, dataset, hospital_id, age, sex, los_hours,
                sepsis, onset_hour]   (onset_hour = -1 if never septic;
                                       patient_id groups a patient's stays --
                                       the train/test split unit)

  hourly.csv   long, SPARSE measurement table (only hours actually measured)
               [stay_id, hour, variable, value, n_meas]

  events.csv   suspected-infection events for Sepsis-3 labeling
               [stay_id, hour, event_type]   event_type in {culture, antibiotic}

Everything is seeded (config.SEED) -> fully reproducible.
"""
from __future__ import annotations

import argparse
import json
from dataclasses import dataclass, field, asdict

import numpy as np
import pandas as pd

from research import config as C


# ─────────────────────────────────────────────────────────────
# Physiological model: stable baseline + signed shift at sepsis peak
# ─────────────────────────────────────────────────────────────
# mean, sd     : population baseline when the patient is stable
# peak_delta   : signed shift applied at sepsis onset (deterioration direction)
# meas_rate    : avg measurements PER HOUR when stable (vitals frequent, labs rare)
# noise        : measurement noise sd
@dataclass(frozen=True)
class VarSpec:
    mean: float
    sd: float
    peak_delta: float
    meas_rate: float
    noise: float


PHYSIO_SPEC: dict[str, VarSpec] = {
    # vitals — measured often
    "heart_rate":  VarSpec(82, 12, +34, 1.10, 2.0),
    "resp_rate":   VarSpec(17, 3.5, +12, 1.00, 1.0),
    "temperature": VarSpec(36.9, 0.4, +1.6, 0.55, 0.1),
    "sbp":         VarSpec(120, 14, -30, 0.95, 2.5),
    "dbp":         VarSpec(70, 10, -16, 0.90, 2.0),
    "map":         VarSpec(87, 11, -22, 0.85, 2.0),
    "spo2":        VarSpec(97.5, 1.5, -7.5, 1.05, 0.6),
    # labs — measured rarely (a few times a day)
    "wbc":         VarSpec(8.5, 2.5, +9.0, 0.10, 0.3),
    "lactate":     VarSpec(1.4, 0.5, +4.2, 0.08, 0.15),
    "creatinine":  VarSpec(0.95, 0.3, +1.4, 0.10, 0.05),
    "platelet":    VarSpec(245, 60, -110, 0.09, 6.0),
    "bilirubin":   VarSpec(0.7, 0.3, +2.2, 0.07, 0.05),
    # SOFA / score support variables (generated so labeling & NEWS2 can run)
    "gcs":         VarSpec(15, 0.3, -4.5, 0.50, 0.2),
    "fio2":        VarSpec(0.30, 0.03, +0.35, 0.45, 0.01),
}

# variables that feed NEWS2/qSOFA/SOFA but are also part of the core model
ALL_VARS = list(PHYSIO_SPEC.keys())

# How many hours before onset the physiological deterioration starts.
# At the 6h-ahead prediction point there is already clear (partial) signal.
DETERIORATION_LEAD_H = 10

# ── Realism knobs (make physiology a STRONG-but-imperfect signal) ──
# Without these the synthetic physiology is trivially separable (AUROC≈1.0),
# which both looks fake and hides the phenomenon: in real data physiology is
# noisy/overlapping, so a model is TEMPTED to lean on the observation-process
# shortcut — which then breaks across hospitals. These knobs reproduce that.
BASELINE_HETEROGENEITY = 0.95   # per-patient baseline offset, in units of each var's sd
SEVERITY_RANGE = (0.35, 1.15)   # per-septic-patient scaling of peak_delta (some occult cases)
PHYSIO_WOBBLE = 0.38            # within-patient measurement-to-measurement noise (× sd)
CHRONIC_ABNORMAL_FRAC = 0.20    # non-septic patients with a persistent organ abnormality

# Chronic abnormality patterns (absolute shifts) for non-septic patients — they
# look sick in one organ system but never become septic, lowering physio AUROC
# the way comorbid ICU patients do in reality.
CHRONIC_PATTERNS = [
    {"creatinine": +1.9},                  # chronic kidney disease
    {"spo2": -4.5, "resp_rate": +4.0},     # COPD / chronic hypoxia
    {"wbc": +5.5},                         # chronic leukocytosis / steroids
    {"platelet": -95.0},                   # chronic thrombocytopenia
    {"heart_rate": +20.0},                 # chronic tachyarrhythmia
    {"bilirubin": +2.4},                   # chronic liver disease
]


@dataclass
class HospitalProfile:
    """A charting culture. `ramp_strength` is the knob that, by differing
    across hospitals, makes the observation-process shortcut fail to transfer."""
    hospital_id: str
    base_meas_multiplier: float   # overall charting intensity
    ramp_strength: float          # extra measuring as patient nears sepsis (THE leak)
    missingness_base: float       # random dropout probability
    prevalence: float             # sepsis rate in this hospital
    physio_shift: float = 0.0     # benign site offset (covariate shift, NOT outcome-linked)


def _mimic_profiles(rng: np.random.Generator) -> list[HospitalProfile]:
    # Single site, consistent protocol -> one strong, uniform ramp.
    return [HospitalProfile(
        hospital_id="MIMIC-BIDMC",
        base_meas_multiplier=1.05,
        ramp_strength=2.6,        # strong, learnable shortcut
        missingness_base=0.05,
        prevalence=0.19,
        physio_shift=0.0,
    )]


def _eicu_profiles(rng: np.random.Generator, n_hospitals: int) -> list[HospitalProfile]:
    # Many sites, heterogeneous charting -> ramp mostly weak/absent & varied,
    # different baseline rates and prevalence. Physiology stays the same elsewhere.
    profiles = []
    for i in range(n_hospitals):
        profiles.append(HospitalProfile(
            hospital_id=f"eICU-{i:03d}",
            base_meas_multiplier=float(rng.uniform(0.5, 1.5)),
            ramp_strength=float(rng.uniform(0.0, 1.1)),     # weak / inconsistent shortcut
            missingness_base=float(rng.uniform(0.05, 0.25)),
            prevalence=float(rng.uniform(0.08, 0.22)),
            physio_shift=float(rng.normal(0.0, 0.4)),       # benign covariate shift
        ))
    return profiles


# ─────────────────────────────────────────────────────────────
# Per-stay generation
# ─────────────────────────────────────────────────────────────
def _deterioration_fraction(hours: np.ndarray, onset: int) -> np.ndarray:
    """Smooth 0->1 ramp over the lead window, peaking at onset, held after."""
    if onset < 0:
        return np.zeros_like(hours, dtype=float)
    start = onset - DETERIORATION_LEAD_H
    frac = (hours - start) / DETERIORATION_LEAD_H
    return np.clip(frac, 0.0, 1.0)


def _generate_stay(stay_id, dataset, prof, rng):
    age = int(np.clip(rng.normal(64, 16), C.MIN_AGE, 95))
    sex = rng.choice(["M", "F"])
    los = int(rng.integers(C.MIN_LOS_HOURS, 73))
    septic = rng.random() < prof.prevalence

    onset = -1
    if septic:
        # onset must leave room for the prediction horizon and some lead-in
        lo = max(C.PREDICTION_HORIZON_H + 2, 6)
        if los - 1 <= lo:
            septic, onset = False, -1
        else:
            onset = int(rng.integers(lo, los))

    hours = np.arange(los)
    dev = _deterioration_fraction(hours, onset)  # (los,)

    # per-patient severity: some septic patients deteriorate only subtly (occult
    # sepsis) so the 6h-ahead physiological signal genuinely overlaps with noise.
    severity = float(rng.uniform(*SEVERITY_RANGE)) if septic else 0.0

    # a fifth of non-septic patients carry a persistent organ abnormality
    chronic = {}
    if not septic and rng.random() < CHRONIC_ABNORMAL_FRAC:
        chronic = CHRONIC_PATTERNS[rng.integers(len(CHRONIC_PATTERNS))]

    rows = []
    for var, spec in PHYSIO_SPEC.items():
        # true physiological trajectory ------------------------------------
        circadian = 0.15 * spec.sd * np.sin(2 * np.pi * hours / 24.0)
        patient_offset = rng.normal(0, BASELINE_HETEROGENEITY * spec.sd)  # different baselines
        baseline = spec.mean + prof.physio_shift * spec.sd + patient_offset + circadian
        true_val = baseline + dev * spec.peak_delta * severity
        if var in chronic:
            true_val = true_val + chronic[var]
        true_val += rng.normal(0, PHYSIO_WOBBLE * spec.sd, size=los)  # physiological wobble

        # measurement process ---------------------------------------------
        # frequency ramps up as the patient nears sepsis; ramp magnitude is
        # the hospital-specific shortcut that won't transfer.
        freq_factor = 1.0 + prof.ramp_strength * dev
        rate = spec.meas_rate * prof.base_meas_multiplier * freq_factor
        n_meas = rng.poisson(rate)
        # random charting dropout
        drop = rng.random(los) < prof.missingness_base
        n_meas = np.where(drop, 0, n_meas)

        measured_hours = np.where(n_meas >= 1)[0]
        for h in measured_hours:
            lo_r, hi_r = C.PHYSIO_RANGES.get(var, (-1e9, 1e9))
            val = float(np.clip(true_val[h] + rng.normal(0, spec.noise), lo_r, hi_r))
            rows.append((stay_id, int(h), var, round(val, 3), int(n_meas[h])))

    stay_rec = dict(
        stay_id=stay_id, patient_id=stay_id,     # one stay per synthetic patient
        dataset=dataset, hospital_id=prof.hospital_id,
        age=age, sex=sex, los_hours=los,
        sepsis=int(septic), onset_hour=int(onset),
    )
    return stay_rec, rows


def _infection_events(stay_rec, rng):
    """Culture + antibiotic events. Septic patients get a suspicion event near
    onset; a minority of non-septic patients also get one (realistic confounder
    so 'was cultured' is not a trivial perfect predictor)."""
    sid, septic, onset, los = (
        stay_rec["stay_id"], stay_rec["sepsis"], stay_rec["onset_hour"], stay_rec["los_hours"]
    )
    ev = []
    if septic:
        cult_h = max(0, onset - int(rng.integers(2, 8)))
        abx_h = min(los - 1, cult_h + int(rng.integers(0, 6)))
        ev.append((sid, cult_h, "culture"))
        ev.append((sid, abx_h, "antibiotic"))
    elif rng.random() < 0.15:  # suspected-but-not-septic
        cult_h = int(rng.integers(0, los))
        ev.append((sid, cult_h, "culture"))
        ev.append((sid, min(los - 1, cult_h + int(rng.integers(0, 8))), "antibiotic"))
    return ev


# ─────────────────────────────────────────────────────────────
# Cohort generation
# ─────────────────────────────────────────────────────────────
def generate_dataset(name, n_stays, profiles, rng, id_prefix):
    stays, hourly, events = [], [], []
    weights = None
    for i in range(n_stays):
        prof = profiles[rng.integers(len(profiles))] if len(profiles) > 1 else profiles[0]
        sid = f"{id_prefix}{i:06d}"
        rec, rows = _generate_stay(sid, name, prof, rng)
        stays.append(rec)
        hourly.extend(rows)
        events.extend(_infection_events(rec, rng))

    stays_df = pd.DataFrame(stays)
    hourly_df = pd.DataFrame(hourly, columns=["stay_id", "hour", "variable", "value", "n_meas"])
    events_df = pd.DataFrame(events, columns=["stay_id", "hour", "event_type"])
    return stays_df, hourly_df, events_df


def main():
    ap = argparse.ArgumentParser(description="Generate synthetic MIMIC/eICU-like ICU cohorts.")
    ap.add_argument("--n-mimic", type=int, default=1200)
    ap.add_argument("--n-eicu", type=int, default=1200)
    ap.add_argument("--n-eicu-hospitals", type=int, default=14)
    ap.add_argument("--seed", type=int, default=C.SEED)
    args = ap.parse_args()

    rng = np.random.default_rng(args.seed)

    print(f"[gen] seed={args.seed}")
    mimic_profiles = _mimic_profiles(rng)
    eicu_profiles = _eicu_profiles(rng, args.n_eicu_hospitals)

    out = {}
    for name, n, profs, prefix in [
        (C.INTERNAL_DATASET, args.n_mimic, mimic_profiles, "M"),
        (C.EXTERNAL_DATASET, args.n_eicu, eicu_profiles, "E"),
    ]:
        stays_df, hourly_df, events_df = generate_dataset(name, n, profs, rng, prefix)
        ddir = C.GENERATED_DIR / name
        ddir.mkdir(parents=True, exist_ok=True)
        stays_df.to_csv(ddir / "stays.csv", index=False)
        hourly_df.to_csv(ddir / "hourly.csv", index=False)
        events_df.to_csv(ddir / "events.csv", index=False)
        prev = stays_df["sepsis"].mean()
        print(f"[gen] {name}: {len(stays_df)} stays  sepsis_prev={prev:.3f}  "
              f"hourly_rows={len(hourly_df)}  -> {ddir}")
        out[name] = dict(stays=len(stays_df), prevalence=float(prev),
                         hourly_rows=int(len(hourly_df)))

    manifest = dict(
        seed=args.seed,
        prediction_horizon_h=C.PREDICTION_HORIZON_H,
        deterioration_lead_h=DETERIORATION_LEAD_H,
        datasets=out,
        mimic_profiles=[asdict(p) for p in mimic_profiles],
        eicu_profiles=[asdict(p) for p in eicu_profiles],
        note="Synthetic data. No real patient information. Safe for LLM/cloud/demo use.",
    )
    (C.GENERATED_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"[gen] manifest -> {C.GENERATED_DIR / 'manifest.json'}")


if __name__ == "__main__":
    main()
