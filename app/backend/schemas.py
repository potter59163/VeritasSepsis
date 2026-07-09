"""Pydantic v2 request/response models for the VeritasSepsis API."""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

ModelName = Literal["physio_only", "obsproc_only", "combined"]


class PatientVitals(BaseModel):
    """A single-timepoint snapshot. All fields optional — missing values are
    imputed with training medians and flagged as 'not measured', which is itself
    an observation-process signal."""
    heart_rate: Optional[float] = Field(None, ge=20, le=250, description="bpm")
    resp_rate: Optional[float] = Field(None, ge=2, le=80, description="breaths/min")
    temperature: Optional[float] = Field(None, ge=30, le=44, description="deg C")
    sbp: Optional[float] = Field(None, ge=40, le=260, description="systolic BP mmHg")
    dbp: Optional[float] = Field(None, ge=10, le=160, description="diastolic BP mmHg")
    map: Optional[float] = Field(None, ge=20, le=200, description="mean arterial pressure mmHg")
    spo2: Optional[float] = Field(None, ge=40, le=100, description="%")
    wbc: Optional[float] = Field(None, ge=0, le=120, description="10^9/L")
    lactate: Optional[float] = Field(None, ge=0, le=30, description="mmol/L")
    creatinine: Optional[float] = Field(None, ge=0, le=20, description="mg/dL")
    platelet: Optional[float] = Field(None, ge=0, le=1200, description="10^9/L")
    bilirubin: Optional[float] = Field(None, ge=0, le=60, description="mg/dL")
    gcs: Optional[float] = Field(15, ge=3, le=15, description="Glasgow Coma Scale (scoring only)")
    fio2: Optional[float] = Field(0.21, ge=0.21, le=1.0, description="fraction inspired O2 (scoring only)")

    model_config = {
        "json_schema_extra": {
            "example": {
                "heart_rate": 122, "resp_rate": 27, "temperature": 38.7, "sbp": 94,
                "dbp": 55, "map": 68, "spo2": 92, "wbc": 17.5, "lactate": 3.6,
                "creatinine": 1.7, "platelet": 112, "bilirubin": 1.4, "gcs": 14, "fio2": 0.40,
            }
        }
    }


class ShapContribution(BaseModel):
    feature: str
    value: Optional[float]
    shap: float
    group: Literal["physiology", "observation"]


class ShapPayload(BaseModel):
    base_value: float           # logit space
    raw_margin: float           # base + sum(shap) == model logit output
    contributions: list[ShapContribution]
    units: str = "logit"
    top_k: int = 10


class Baselines(BaseModel):
    qsofa: int
    qsofa_flag: bool
    news2: int
    news2_risk: str


class InputCheck(BaseModel):
    """Out-of-distribution guard result for the submitted snapshot."""
    flagged: bool
    distance: float
    threshold: float
    top_variable: Optional[str] = None


class RiskResponse(BaseModel):
    model_name: ModelName
    risk_probability: float
    lead_time_hours: int
    shap: ShapPayload
    baselines: Baselines
    input_check: Optional[InputCheck] = None
    disclaimer: str
