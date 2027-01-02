import json
import os

import joblib
import pandas as pd
from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.http import require_POST
from django_q.models import Task
from django_q.tasks import async_task

from .models import TrainingLock
from .pipeline import get_model_paths, plot_combined_forecast

VALID_PRICE_TYPES = ("local", "premium")

FORECAST_TABLE_CLASSES = "min-w-full divide-y divide-gray-200 dark:divide-gray-700"
TABLE_HTML_REPLACEMENTS = (
    ("<thead>", '<thead class="bg-gray-50 dark:bg-gray-800/70">'),
    ("<tbody>", '<tbody class="divide-y divide-gray-200 dark:divide-gray-700">'),
    (
        "<th>",
        '<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">',
    ),
    (
        "<td>",
        '<td class="px-6 py-4 whitespace-nowrap text-left text-gray-900 dark:text-gray-100">',
    ),
)

UP_ARROW = '<svg class="w-6 h-6 text-green-500 dark:text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 10l7-7m0 0l7 7m-7-7v18"></path></svg>'
DOWN_ARROW = '<svg class="w-6 h-6 text-red-500 dark:text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 14l-7 7m0 0l-7-7m7 7V3"></path></svg>'
STABLE_LINE = '<svg class="w-6 h-6 text-gray-500 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h14"></path></svg>'


def _first_missing_artifact(paths, required_keys):
    for key in required_keys:
        if not os.path.exists(paths[key]):
            return os.path.basename(paths[key])
    return None


def _missing_artifact_response(price_type, missing_artifact):
    return JsonResponse(
        {
            "error": (
                f"Artifact {missing_artifact} not found for '{price_type}' model. "
                "Please train it first."
            )
        },
        status=404,
    )


def _build_prediction_table(cached_predictions, selected_province):
    """Formats the forecast table and returns its HTML plus min/max values."""
    df_for_table = cached_predictions[selected_province]["predicted"].copy()

    df_for_table["Prediction"] = df_for_table["Prediction"].round(0)
    df_for_table["Date"] = df_for_table["Date"].dt.strftime("%d-%m-%Y")

    if selected_province == "All":
        df_for_table = df_for_table.rename(columns={"Prediction": "Price"})

    price_column = "Price" if "Price" in df_for_table.columns else "Prediction"
    df_for_table[price_column] = df_for_table[price_column].astype(int)

    price_diff = df_for_table[price_column].diff()
    df_for_table["Status"] = price_diff.apply(
        lambda x: UP_ARROW if x > 0 else (DOWN_ARROW if x < 0 else STABLE_LINE)
    )
    if not df_for_table.empty:
        df_for_table.iloc[0, df_for_table.columns.get_loc("Status")] = STABLE_LINE

    if df_for_table.empty:
        highest_prediction = None
        lowest_prediction = None
    else:
        highest_prediction = int(df_for_table[price_column].max())
        lowest_prediction = int(df_for_table[price_column].min())

    forecast_table_html = df_for_table.to_html(
        classes=FORECAST_TABLE_CLASSES,
        border=0,
        index=False,
        escape=False,
    )
    for old, new in TABLE_HTML_REPLACEMENTS:
        forecast_table_html = forecast_table_html.replace(old, new)

    return forecast_table_html, highest_prediction, lowest_prediction


@require_POST
def start_training_view(request):
    """
    Starts the model training task based on the provided price_type,
    ensuring only one runs at a time using a database lock.
    """
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=403)

    try:
        data = json.loads(request.body)
        price_type = data.get("price_type")

        if price_type not in VALID_PRICE_TYPES:
            return JsonResponse(
                {"error": "Invalid 'price_type'. Must be 'local' or 'premium'."},
                status=400,
            )

        with transaction.atomic():
            lock, _ = TrainingLock.objects.select_for_update().get_or_create(pk=1)

            if lock.is_locked:
                return JsonResponse(
                    {
                        "error": "A training task is already in progress. Please wait for it to complete."
                    },
                    status=409,
                )

            task_name = "rfr_model.q_tasks.train_on_all_datasets_task"
            in_progress_tasks = Task.objects.filter(
                func=task_name, success__isnull=True
            ).count()
            if in_progress_tasks > 0:
                return JsonResponse(
                    {
                        "error": "A training task is already in progress (according to Django Q). Please wait."
                    },
                    status=409,
                )

            lock.is_locked = True
            lock.save()
            async_task(
                task_name,
                price_type,
                hook="rfr_model.hooks.training_complete_hook",
                timeout=300,
            )

        return JsonResponse(
            {
                "message": f"Model training for '{price_type}' started in the background."
            },
            status=202,
        )
    except json.JSONDecodeError:
        return JsonResponse({"error": "Invalid JSON in request body."}, status=400)
    except Exception as e:
        return JsonResponse(
            {"error": f"Failed to start training: {e!s}"}, status=500
        )


def prediction_results_view(request):
    """
    Loads the pre-computed forecast and evaluation data for a given
    price_type and returns them. Can also generate forecast based on
    a selected province.
    """
    selected_province = request.GET.get("province") or "All"
    sugar_type = request.GET.get("price_type") or "local"

    if sugar_type not in VALID_PRICE_TYPES:
        return JsonResponse(
            {"error": "Invalid 'price_type'. Must be 'local' or 'premium'."}, status=400
        )

    try:
        paths = get_model_paths(sugar_type)
        missing_artifact = _first_missing_artifact(
            paths,
            [
                "eval_plot_path",
                "evaluation_metrics_path",
                "df_transformed_path",
                "cached_predictions_path",
                "eval_plot_line_path",
            ],
        )
        if missing_artifact:
            return _missing_artifact_response(sugar_type, missing_artifact)

        # Load necessary artifacts
        evaluation_metrics = joblib.load(paths["evaluation_metrics_path"])
        df_transformed = joblib.load(paths["df_transformed_path"])
        cached_predictions = joblib.load(paths["cached_predictions_path"])
        eval_plot_line_data = joblib.load(paths["eval_plot_line_path"])

        # Determine prediction start date
        prediction_start_date = df_transformed["Date"].max() + pd.Timedelta(days=1)

        # Get list of all provinces for the dropdown
        all_provinces_list = ["All"] + sorted(
            df_transformed["Province"].unique().tolist()
        )

        # Validate selected_province
        if selected_province not in all_provinces_list:
            return JsonResponse(
                {"error": f"Province '{selected_province}' not found."}, status=400
            )

        # Determine previous and next provinces for navigation
        current_index = all_provinces_list.index(selected_province)
        prev_province = (
            all_provinces_list[current_index - 1] if current_index > 0 else None
        )
        next_province = (
            all_provinces_list[current_index + 1]
            if current_index < len(all_provinces_list) - 1
            else None
        )

        # Get data from cache
        province_data = cached_predictions[selected_province]
        df_historical_for_plot = province_data["historical"]
        df_predicted_for_plot = province_data["predicted"]

        if selected_province == "All":
            plot_title = f"{sugar_type.capitalize()} Sugar Prices Forecast (Mean)"
        else:
            plot_title = (
                f"{sugar_type.capitalize()} Sugar Prices Forecast ({selected_province})"
            )

        forecast_table_html, highest_prediction, lowest_prediction = (
            _build_prediction_table(cached_predictions, selected_province)
        )

        # Historical data for plotting (full dataset history)
        df_historical_for_plot = df_historical_for_plot.copy()

        # Determine RMSE for confidence band
        rmse_val = None
        if evaluation_metrics:
            if selected_province and selected_province != "All":
                p_metrics = evaluation_metrics.get("by_province", {}).get(
                    selected_province
                )
                if p_metrics and "RMSE" in p_metrics:
                    rmse_val = p_metrics["RMSE"]
            if rmse_val is None:
                ov_metrics = evaluation_metrics.get("overall", {})
                if ov_metrics and "RMSE" in ov_metrics:
                    rmse_val = ov_metrics["RMSE"]

        # Generate Plotly data dynamically
        plotly_combined_plot_data = plot_combined_forecast(
            df_historical_for_plot,
            df_predicted_for_plot,
            title=plot_title,
            rmse=rmse_val,
        )

        last_observed_price = None
        last_observed_date = None
        if (
            not df_historical_for_plot.empty
            and "Price" in df_historical_for_plot.columns
        ):
            last_observed_price = float(df_historical_for_plot["Price"].iloc[-1])
            d_hist = df_historical_for_plot["Date"].iloc[-1]
            last_observed_date = f"{d_hist.day} {d_hist.strftime('%b %Y')}"

        latest_predicted_price = None
        latest_predicted_date = None
        if not df_predicted_for_plot.empty:
            pred_col = (
                "Prediction"
                if "Prediction" in df_predicted_for_plot.columns
                else "Price"
            )
            latest_predicted_price = float(df_predicted_for_plot[pred_col].iloc[-1])
            d_pred = df_predicted_for_plot["Date"].iloc[-1]
            latest_predicted_date = f"{d_pred.day} {d_pred.strftime('%b %Y')}"

        price_delta_percent = None
        if (
            last_observed_price is not None
            and latest_predicted_price is not None
            and last_observed_price != 0
        ):
            price_delta_percent = round(
                ((latest_predicted_price - last_observed_price) / last_observed_price)
                * 100,
                2,
            )

        return JsonResponse(
            {
                "forecast_table": forecast_table_html,
                "evaluation_metrics": evaluation_metrics,
                "combined_plot_data": plotly_combined_plot_data,
                "eval_plot_line_data": eval_plot_line_data,
                "provinces": all_provinces_list,
                "selected_province": selected_province,
                "prev_province": prev_province,
                "next_province": next_province,
                "prediction_start_date": prediction_start_date.strftime("%Y-%m-%d"),
                "price_type": sugar_type,
                "highest_prediction": highest_prediction,
                "lowest_prediction": lowest_prediction,
                "last_observed_price": last_observed_price,
                "last_observed_date": last_observed_date,
                "latest_predicted_price": latest_predicted_price,
                "latest_predicted_date": latest_predicted_date,
                "price_delta_percent": price_delta_percent,
            }
        )
    except Exception as e:
        return JsonResponse(
            {"error": f"Failed to generate results: {e!s}"}, status=500
        )


def prediction_table_view(request):
    """
    Generates and returns only the prediction table HTML based on
    the selected province and price_type.
    """
    selected_province = request.GET.get("province") or "All"
    price_type = request.GET.get("price_type") or "local"

    if price_type not in VALID_PRICE_TYPES:
        return JsonResponse(
            {"error": "Invalid 'price_type'. Must be 'local' or 'premium'."}, status=400
        )

    try:
        paths = get_model_paths(price_type)
        missing_artifact = _first_missing_artifact(
            paths, ["cached_predictions_path", "df_transformed_path"]
        )
        if missing_artifact:
            return _missing_artifact_response(price_type, missing_artifact)

        # Load necessary artifacts
        cached_predictions = joblib.load(paths["cached_predictions_path"])
        df_transformed = joblib.load(paths["df_transformed_path"])

        # Get list of all provinces for validation
        all_provinces = sorted(df_transformed["Province"].unique().tolist())
        if selected_province not in all_provinces and selected_province != "All":
            return JsonResponse(
                {"error": f"Province '{selected_province}' not found."}, status=400
            )

        forecast_table_html, highest_prediction, lowest_prediction = (
            _build_prediction_table(cached_predictions, selected_province)
        )

        return JsonResponse(
            {
                "forecast_table": forecast_table_html,
                "highest_prediction": highest_prediction,
                "lowest_prediction": lowest_prediction,
            }
        )

    except Exception as e:
        return JsonResponse(
            {"error": f"Failed to generate prediction table: {e!s}"}, status=500
        )
