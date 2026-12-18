from __future__ import annotations

import pandas as pd
import pytest

from ai.train_shelf_life_model import train


def base_row():
    return {
        "food_category": "Fruits",
        "storage_type": "Refrigerator",
        "storage_temperature_c": 4.0,
        "opened": False,
        "packaging_type": "unsealed",
        "initial_condition": "good",
        "days_since_purchase": 2,
        "remaining_life_days": 14,
        "observation_id": "obs-1",
        "source_ref": "dataset://verified-source/row/1",
        "license_or_consent": "research dataset license",
    }


def test_trainer_requires_provenance_columns(tmp_path):
    row = base_row()
    row.pop("source_ref")
    csv = tmp_path / "observations.csv"
    pd.DataFrame([row]).to_csv(csv, index=False)
    with pytest.raises(ValueError, match="source_ref"):
        train(csv, tmp_path / "model.joblib")


def test_trainer_rejects_missing_provenance_in_a_row(tmp_path):
    row = base_row() | {"source_ref": None}
    csv = tmp_path / "observations.csv"
    pd.DataFrame([row]).to_csv(csv, index=False)
    with pytest.raises(ValueError, match="Every row requires a non-empty source_ref"):
        train(csv, tmp_path / "model.joblib")
