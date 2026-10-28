"""
VeritasSepsis — central configuration & operational definitions.

Every magic number that defines the research lives here so the whole
pipeline is reproducible (CLAUDE.md §1.4, §8.5). Import this everywhere;
never hard-code thresholds in modules.
"""
from __future__ import annotations

import os
from pathlib import Path

# ─────────────────────────────────────────────────────────────
# Reproducibility
# ─────────────────────────────────────────────────────────────
SEED = 42

# ─────────────────────────────────────────────────────────────
# Paths
# ─────────────────────────────────────────────────────────────
RESEARCH_DIR = Path(__file__).resolve().parent
PROJECT_DIR = RESEARCH_DIR.parent

DATA_DIR = RESEARCH_DIR / "data"
GENERATED_DIR = DATA_DIR / "generated"          # synthetic cohorts (gitignored)
ARTIFACTS_DIR = RESEARCH_DIR / "artifacts"      # trained models (gitignored)
OUTPUTS_DIR = RESEARCH_DIR / "outputs"          # figures, metrics (gitignored)

# Real (deidentified) PhysioNet extractions land here after extract_mimic.py /
# extract_eicu.py run — same canonical stays/hourly/events schema as GENERATED_DIR,
# never committed (contains real, if small-sample, patient data — see .gitignore).
REAL_DEMO_DIR = DATA_DIR / "real_demo"

# Which cohort source build_features._load() reads from. Defaults to the
# synthetic cohorts so nothing changes for existing runs; set the env var to
# switch to the real PhysioNet demo extractions once extract_mimic.py /
# extract_eicu.py have been run. This is the ONLY switch needed — every
# downstream stage (labeling, features, train, validate, SHAP) is unchanged.
DATA_SOURCE = os.environ.get("VERITAS_DATA_SOURCE", "generated")  # "generated" | "real_demo"
ACTIVE_DATA_DIR = GENERATED_DIR if DATA_SOURCE == "generated" else REAL_DEMO_DIR

# Where the pipeline exports results for the product to ship with.
# These ARE committed — they are aggregate numbers, never patient rows.
APP_DATA_DIR = PROJECT_DIR / "app" / "backend" / "data"

for _d in (GENERATED_DIR, REAL_DEMO_DIR, ARTIFACTS_DIR, OUTPUTS_DIR, APP_DATA_DIR):
    _d.mkdir(parents=True, exist_ok=True)

# ─────────────────────────────────────────────────────────────
# Operational definitions (committed in CLAUDE.md §1.4)
# ─────────────────────────────────────────────────────────────
# Predict sepsis this many hours BEFORE Sepsis-3 onset. Fixed at 6 (not a range).
PREDICTION_HORIZON_H = 6

# Time discretisation: one feature row per hour of ICU stay.
WINDOW_HOURS = 1

# Lookback window (hours) over which per-hour aggregates are computed.
LOOKBACK_HOURS = 6

# Cap (hours) for the "time since last measurement" observation-process feature.
OBS_INTERVAL_CAP = 48

# build_feature_matrix() processes this many stays at a time (dense per-hour grid
# + pivot), rather than all stays at once -- bounds peak memory regardless of
# dataset size. Demo/synthetic cohorts fit in one batch; full eICU (~180k stays,
# long average LOS) does not -- the dense grid + pivot blew past available RAM
# at full scale before this was added.
FEATURE_BATCH_STAYS = 10_000

# Minimum patient age to include (adults only).
MIN_AGE = 18

# A patient must have at least this many hours of ICU data to be usable.
MIN_LOS_HOURS = 8

# Sepsis-3: SOFA must rise by >= this amount to count as organ dysfunction.
SOFA_DELTA_THRESHOLD = 2

# SOFA respiration uses SpO2/FiO2 (S/F) in place of PaO2/FiO2, but S/F only maps
# onto a PaO2/FiO2 band while SpO2 <= 97% -- above that the oxyhaemoglobin curve
# is flat (the 512/357/214/89 cut-offs were derived on that range). Readings
# above it score 0. Without this cap, room air (FiO2 0.21) gives at most
# 100/0.21 = 476 < 512, i.e. one free respiration point for every patient.
SF_MAX_VALID_SPO2 = 97

# Suspected infection = first antibiotic administration (not culture+antibiotic
# pairing -- eICU-CRD's microbiology table covers only ~1.5% of stays, a
# documented eICU limitation, not a bug; verified via
# research/data/check_microlab_coverage.py before this change). Applied
# identically to MIMIC and eICU so the two hospitals stay comparable.
# Look-ahead window after antibiotic start during which a SOFA rise still
# counts as this same infection episode (MIT-LCP Sepsis-3 convention).
SUSPICION_LOOKAHEAD_H = 24
SUSPICION_LOOKBACK_H = 48

# ─────────────────────────────────────────────────────────────
# Physiological variables (group A)
# ─────────────────────────────────────────────────────────────
# Vital signs + labs we model. Each is aggregated per hour as last/mean/max/min.
VITALS = ["heart_rate", "resp_rate", "temperature", "sbp", "dbp", "map", "spo2"]
LABS = ["wbc", "lactate", "creatinine", "platelet", "bilirubin"]
PHYSIO_VARS = VITALS + LABS

PHYSIO_AGGS = ["last", "mean", "max", "min"]

# Plausible physiological ranges (used to clip synthetic noise & sanity-check).
PHYSIO_RANGES = {
    "heart_rate": (30, 200),     # bpm
    "resp_rate": (4, 60),        # breaths/min
    "temperature": (33.0, 42.0), # deg C
    "sbp": (50, 220),            # mmHg
    "dbp": (20, 140),            # mmHg
    "map": (30, 180),            # mmHg
    "spo2": (60, 100),           # %
    "wbc": (0.1, 80.0),          # 10^9/L
    "lactate": (0.3, 20.0),      # mmol/L
    "creatinine": (0.2, 15.0),   # mg/dL
    "platelet": (5, 800),        # 10^9/L
    "bilirubin": (0.1, 40.0),    # mg/dL
}

# ─────────────────────────────────────────────────────────────
# Observation-process variables (group B) — the project's core thesis
# ─────────────────────────────────────────────────────────────
# Per hourly window, for each measured variable we derive:
#   *_count    : number of measurements that hour      (frequency)
#   *_interval : minutes since previous measurement     (timing)
#   *_missing  : 1 if not measured this hour else 0      (missingness)
OBS_PROCESS_KINDS = ["count", "interval", "missing"]

# Feature sets compared in the ablation (CLAUDE.md §3 step 3).
FEATURE_SETS = ["A_physio", "B_obs", "AB_combined"]

# ─────────────────────────────────────────────────────────────
# Hospitals / datasets
# ─────────────────────────────────────────────────────────────
# Internal development set (single hospital) vs external validation (many hospitals).
INTERNAL_DATASET = "mimic"   # MIMIC-IV  — Beth Israel Deaconess, single site
EXTERNAL_DATASET = "eicu"    # eICU-CRD  — 200+ hospitals
