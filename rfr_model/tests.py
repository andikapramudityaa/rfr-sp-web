import os
import tempfile
from pathlib import Path

import pandas as pd
from django.test import SimpleTestCase, override_settings

from rfr_model.pipeline import (
    clean_data,
    forecast_future_data,
    get_model_paths,
    load_and_prepare_df,
    merge_data,
    plot_actual_vs_prediction_line,
    plot_combined_forecast,
    train_model,
    transform_data,
)


def build_wide_frame(days=50):
    dates = pd.date_range("2024-01-01", periods=days, freq="D")
    date_columns = [d.strftime("%d/ %m/ %Y") for d in dates]
    base_prices = {"Aceh": 15000, "Bali": 17000}

    rows = []
    for province, base_price in base_prices.items():
        row = {"Province": province}
        for index, column in enumerate(date_columns):
            price = base_price + (index % 7) * 100
            row[column] = f"{price:,}"
        rows.append(row)
    return pd.DataFrame(rows)


def build_transformed(days=50):
    wide = build_wide_frame(days=days)
    cleaned = clean_data(wide)
    merged = merge_data([cleaned])
    return transform_data(merged)


class ModelPathsTests(SimpleTestCase):
    def test_invalid_price_type_raises(self):
        with self.assertRaises(ValueError):
            get_model_paths("brown")

    def test_paths_are_created_under_base_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            with override_settings(BASE_DIR=Path(tmp)):
                paths = get_model_paths("local")
            self.assertTrue(os.path.isdir(paths["model_dir"]))
            self.assertTrue(paths["model_path"].endswith("rfr_model.joblib"))


class DataPreparationTests(SimpleTestCase):
    def test_load_and_prepare_df_renames_and_filters(self):
        wide = build_wide_frame(days=3)
        raw = wide.rename(columns={"Province": "Komoditas (Rp)"})
        raw.insert(0, "No", [1, 2])
        date_columns = [c for c in wide.columns if c != "Province"]
        extra = pd.DataFrame(
            [
                {"No": 1, "Komoditas (Rp)": "Semua Provinsi", **{c: "1" for c in date_columns}},
                {"No": 2, "Komoditas (Rp)": "Maluku Utara", **{c: "1" for c in date_columns}},
            ]
        )
        raw = pd.concat([raw, extra], ignore_index=True)

        with tempfile.TemporaryDirectory() as tmp:
            file_path = Path(tmp) / "sample.xlsx"
            raw.to_excel(file_path, index=False)
            prepared = load_and_prepare_df(file_path)

        self.assertIn("Province", prepared.columns)
        self.assertNotIn("No", prepared.columns)
        self.assertEqual(
            sorted(prepared["Province"].unique().tolist()), ["Aceh", "Bali"]
        )

    def test_load_and_prepare_df_missing_province_column_raises(self):
        with tempfile.TemporaryDirectory() as tmp:
            file_path = Path(tmp) / "invalid.xlsx"
            pd.DataFrame({"01/ 01/ 2024": [1, 2]}).to_excel(file_path, index=False)
            with self.assertRaises(ValueError):
                load_and_prepare_df(file_path)

    def test_clean_data_melts_fills_and_rounds(self):
        wide = build_wide_frame(days=4)
        wide.iloc[0, 1] = "-"
        cleaned = clean_data(wide)

        self.assertEqual(set(cleaned.columns), {"Province", "Date", "Price"})
        self.assertEqual(len(cleaned), 8)
        self.assertFalse(cleaned["Price"].isna().any())
        self.assertEqual(cleaned["Price"].dtype, int)
        self.assertEqual(cleaned["Date"].nunique(), 4)

    def test_merge_data_keeps_last_duplicate(self):
        first = pd.DataFrame(
            {
                "Province": ["Aceh", "Aceh"],
                "Date": pd.to_datetime(["2024-01-01", "2024-01-02"]),
                "Price": [100, 200],
            }
        )
        second = pd.DataFrame(
            {
                "Province": ["Aceh"],
                "Date": pd.to_datetime(["2024-01-02"]),
                "Price": [250],
            }
        )
        merged = merge_data([first, second])
        self.assertEqual(len(merged), 2)
        latest = merged[merged["Date"] == pd.Timestamp("2024-01-02")].iloc[0]
        self.assertEqual(latest["Price"], 250)

    def test_transform_data_creates_lag_and_time_features(self):
        transformed, mapping = transform_data(
            clean_data(build_wide_frame(days=5))
        )
        self.assertEqual(set(mapping.keys()), {"Aceh", "Bali"})
        self.assertEqual(mapping["Aceh"], 0)
        for column in ("Province_id", "lag_1", "month", "year"):
            self.assertIn(column, transformed.columns)
        self.assertFalse(transformed["lag_1"].isna().any())
        # First day of each province has no lag and is dropped
        self.assertEqual(len(transformed), 8)


class TrainingAndForecastTests(SimpleTestCase):
    def test_train_model_returns_metrics_and_plot_data(self):
        transformed, _ = build_transformed(days=50)
        model, metrics, df_eval, line_plot_data = train_model(transformed, "local")

        self.assertIn("overall", metrics)
        self.assertIn("by_province", metrics)
        self.assertEqual(metrics["split_ratio"]["train"], 0.8)
        self.assertEqual(metrics["split_ratio"]["val"], 0.1)
        for key in ("RMSE", "MAPE", "Val_RMSE", "Train_RMSE"):
            self.assertIn(key, metrics["overall"])
        expected_test_size = len(transformed) - int(len(transformed) * 0.9)
        self.assertEqual(len(df_eval), expected_test_size)
        self.assertTrue(df_eval["Predicted"].notna().all())
        self.assertIn("data", line_plot_data)
        self.assertIn("layout", line_plot_data)
        self.assertTrue(line_plot_data["data"])

    def test_forecast_future_data_returns_horizon(self):
        transformed, mapping = build_transformed(days=20)
        model, _, _, _ = train_model(transformed, "local")

        forecast = forecast_future_data(
            transformed, mapping, model, selected_province="Aceh"
        )
        self.assertEqual(len(forecast), 180)
        self.assertEqual(set(forecast["Province"].unique()), {"Aceh"})
        last_known = transformed["Date"].max()
        self.assertEqual(forecast["Date"].min(), last_known + pd.Timedelta(days=1))
        self.assertEqual(forecast["Date"].max(), last_known + pd.Timedelta(days=180))

    def test_plot_combined_forecast_adds_confidence_band(self):
        transformed, _ = build_transformed(days=20)
        historical = transformed[transformed["Province"] == "Aceh"].copy()
        forecast = pd.DataFrame(
            {
                "Date": pd.date_range("2024-04-01", periods=10, freq="D"),
                "Province": "Aceh",
                "Prediction": [15000 + i for i in range(10)],
            }
        )
        plot = plot_combined_forecast(
            historical, forecast, title="Test", rmse=100
        )
        self.assertIn("data", plot)
        self.assertIn("layout", plot)
        names = [trace["name"] for trace in plot["data"]]
        self.assertIn("Confidence Upper", names)
        self.assertIn("Confidence Band", names)
        self.assertIn("Forecast", names)
        self.assertIn("range", plot["layout"]["xaxis"])

    def test_plot_actual_vs_prediction_line_structure(self):
        transformed, _ = build_transformed(days=20)
        _, _, df_eval, _ = train_model(transformed, "local")
        plot = plot_actual_vs_prediction_line(df_eval, "premium")
        self.assertIn("data", plot)
        self.assertIn("layout", plot)
        names = [trace["name"] for trace in plot["data"]]
        self.assertIn("Mean - Actual", names)
        self.assertIn("Mean - Predicted", names)
