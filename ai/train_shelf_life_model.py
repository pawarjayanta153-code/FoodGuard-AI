"""Optional research pipeline; never used by the runtime unless separately validated.

Expected CSV columns: food_category, storage_type, storage_temperature_c,
opened, packaging_type, initial_condition, days_since_purchase, remaining_life_days,
observation_id, source_ref, license_or_consent.
The model is not trained by default because this repository does not contain a
labeled, representative spoilage-outcome dataset.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.metrics import mean_absolute_error, median_absolute_error
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.ensemble import HistGradientBoostingRegressor

CATEGORICAL = ["food_category", "storage_type", "opened", "packaging_type", "initial_condition"]
NUMERIC = ["storage_temperature_c", "days_since_purchase"]
TARGET = "remaining_life_days"


def train(csv_path: Path, output: Path) -> dict:
    data = pd.read_csv(csv_path)
    provenance = ["observation_id", "source_ref", "license_or_consent"]
    required = set(CATEGORICAL + NUMERIC + [TARGET] + provenance)
    missing = sorted(required - set(data.columns))
    if missing:
        raise ValueError(f"Missing required labeled-data columns: {', '.join(missing)}")
    for column in provenance:
        if int(data[column].isna().sum()) > 0:
            raise ValueError(f"Every row requires a non-empty {column} provenance field.")
        data[column] = data[column].astype(str).str.strip()
        if int(data[column].eq("").sum()) > 0:
            raise ValueError(f"All training rows require a non-empty {column} provenance field.")
    data = data.dropna(subset=list(required)).copy()
    if data["observation_id"].duplicated().any():
        raise ValueError("observation_id values must be unique so repeated records are not counted as independent observations.")
    if len(data) < 100:
        raise ValueError("At least 100 complete labeled observations are required for the evaluation split.")
    counts = {}
    for category in data["food_category"].astype(str).tolist():
        counts[category] = counts.get(category, 0) + 1
    if len(counts) < 3 or min(counts.values(), default=0) < 15:
        raise ValueError("Need at least 15 observations in each of three food categories before evaluation.")
    groups = data["food_category"].astype(str)
    splitter = GroupShuffleSplit(n_splits=1, test_size=.25, random_state=42)
    train_idx, test_idx = next(splitter.split(data, groups=groups, y=data[TARGET]))
    numeric = NUMERIC.copy()
    if "storage_humidity" in data.columns:
        humidity = pd.to_numeric(data["storage_humidity"], errors="coerce")
        if not humidity.between(0, 100).all():
            raise ValueError("Measured storage humidity must be between 0 and 100 percent.")
        numeric.append("storage_humidity")
    prep = ColumnTransformer([
        ("categorical", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CATEGORICAL),
        ("numeric", StandardScaler(), numeric),
    ])
    model = Pipeline([("features", prep), ("regressor", HistGradientBoostingRegressor(max_iter=160, random_state=42))])
    model.fit(data.iloc[train_idx][CATEGORICAL + numeric], data.iloc[train_idx][TARGET])
    predictions = model.predict(data.iloc[test_idx][CATEGORICAL + numeric])
    metrics = {
        "train_rows": int(len(train_idx)),
        "test_rows": int(len(test_idx)),
        "held_out_categories": sorted(groups.iloc[test_idx].unique().tolist()),
        "mae_days": float(mean_absolute_error(data.iloc[test_idx][TARGET], predictions)),
        "median_absolute_error_days": float(median_absolute_error(data.iloc[test_idx][TARGET], predictions)),
        "status": "evaluation_only_not_approved_for_runtime",
        "warning": "The required provenance fields are recorded but are not independently verified; operators must validate source authenticity, consent/license, leakage, category coverage and external performance. Metrics are not food-safety measures.",
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, output)
    output.with_suffix(".metrics.json").write_text(json.dumps(metrics, indent=2) + "\n")
    return metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("ai/artifacts/research_model.joblib"))
    args = parser.parse_args()
    print(json.dumps(train(args.csv, args.output), indent=2))
