<div align="center">

# VeritasSepsis

### Proof of trust for medical AI

**An explainable sepsis early-warning platform that predicts onset 6 hours ahead, and proves whether the model can be trusted when it moves to a new hospital.**

`Sepsis-3` · `XGBoost` · `SHAP` · `Cross-hospital calibration` · `FastAPI` · `Next.js`
TICTA 2026

</div>

---

## The one idea

Most sepsis models report a single number: accuracy at one hospital. VeritasSepsis asks the question that decides whether such a model is safe to deploy:

> **Is the model reading the *patient*, or just reading the *chart*?**

When a patient deteriorates, clinicians measure them more often. A model can quietly learn that *measurement frequency* predicts sepsis, an artefact of one hospital's **observation process**, not the patient's physiology. It looks brilliant at home and **collapses when moved to another hospital** with different charting habits.

VeritasSepsis makes this visible, measurable, and impossible to ignore, across two pages:

| | What it shows |
|---|---|
| **Home, Predict** | Pick an example patient or fill in vitals and labs, get a 6-hour sepsis risk score with a full SHAP explanation, compared side by side with qSOFA / NEWS2 |
| **How it works** | One scrollable page: a 4-step "how we built it" explainer, the MIMIC-IV vs eICU cross-hospital trust dashboard (AUROC, AUPRC, calibration, per-model selector), and the interactive "Catch the AI cheating" toggle, plus an honest note on data provenance |

### The result (synthetic demonstration data)

| Model | AUROC MIMIC | AUROC eICU | Drop | Process reliance |
|---|---|---|---|---|
| **Physiology only** (honest) | 0.980 | 0.952 | **-2.8%** | 0% |
| **Observation-process** (cheat) | 0.987 | 0.717 | **-27.3%** | 100% |
| **Combined A+B** (deployed reality) | 0.997 | 0.933 | -6.4% | 44% |

> **RQ4:** correlation between a model's reliance on the observation process and its cross-hospital AUROC drop = **+0.95**. The more it cheats, the harder it falls.

> **Honest note:** PhysioNet data-access approval is expected within the next few days. Every number above comes from the synthetic-data proof-of-concept pipeline described below, not real clinical data yet. The models, training and validation methodology are real; only the patient rows are synthetic. Same pipeline, real data, once approved.

---

## Repository layout

```
TICTA/
├── CLAUDE.md                 # project brief / "brain"
├── research/                 # ── ML pipeline (the science) ──
│   ├── REFERENCE.md          #   grounding doc: Sepsis-3, NEWS2, calibration, schema (cited)
│   ├── config.py             #   every threshold & seed in one place
│   ├── data/                  #   synthetic ICU cohort generator (MIMIC/eICU mirror)
│   ├── labeling/              #   Sepsis-3: SOFA, suspected infection, onset
│   ├── features/              #   group A (physiology) / group B (observation-process)
│   ├── baselines/             #   qSOFA, NEWS2
│   ├── train/                 #   XGBoost × 3 feature sets
│   ├── validate/              #   cross-hospital metrics + calibration
│   ├── shap_analysis/         #   process-reliance ratio (RQ2/RQ4)
│   ├── export_product.py      #   aggregate results, product (no patient rows)
│   └── run_pipeline.py        #   one command, end to end
└── app/
    ├── backend/                # FastAPI: serve prediction + SHAP + dashboards
    └── frontend/                # Next.js: predictor + "how it works" page
```

**Research / product separation is strict** (CLAUDE.md rule 4): only aggregate numbers and model weights cross from `research/` into `app/`. No patient row ever touches the API, the frontend, or any LLM.

---

## Quick start

### 1 · Research pipeline (generates everything the product needs)

```bash
cd TICTA
python -m pip install -r research/requirements.txt
python -m research.run_pipeline           # generate → train → validate → SHAP → export
```

This writes models and aggregate result JSONs into `app/backend/data/` (mirrored into `app/frontend/data/` by the export step).

### 2 · Backend

```bash
python -m pip install -r app/backend/requirements.txt
python -m app.backend.precompute_demos     # bundle demo predictions for offline demo
python -m uvicorn app.backend.main:app --reload --port 8000
# docs at http://localhost:8000/docs
```

> Run uvicorn as `python -m uvicorn ...`, not bare `uvicorn ...`. On machines with multiple Python installs, a bare `uvicorn` on PATH can resolve to a different Python than the one with the ML dependencies installed, and the server will fail to import the models.

### 3 · Frontend

```bash
cd app/frontend
npm install
cp .env.local.example .env.local           # points at http://localhost:8000
npm run dev                                 # http://localhost:3000
```

> The "How it works" page reads bundled result JSONs, so the cross-hospital dashboard and the cheating-AI demo work even with the backend offline. The home page's live predictor needs the backend (it falls back to bundled demo cases otherwise).

---

## Data & ethics

- Built and demoed entirely on **synthetic** ICU data that mirrors the MIMIC-IV / eICU schema, safe to run anywhere, including cloud and LLM-assisted development.
- PhysioNet credentialed access to real MIMIC-IV / eICU is pending approval, expected within the next few days. Once granted, real extractions are processed **locally only**; the pipeline reads the same canonical tables, so swapping `research/data/generated/` for real extractions needs no logic change.
- **Decision support, not a diagnosis.** Every prediction ships with a SHAP explanation and a disclaimer.

See [`research/REFERENCE.md`](research/REFERENCE.md) for the full clinical and technical grounding with citations.
