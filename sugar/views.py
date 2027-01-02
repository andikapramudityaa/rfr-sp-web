import json
import os
from datetime import datetime
from urllib.parse import urlencode

import joblib
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.decorators import login_required
from django.core.paginator import Paginator
from django.http import FileResponse, Http404, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.views.decorators.http import require_POST
from rfr_model.pipeline import get_model_paths

from .models import UploadedFile

VALID_PRICE_TYPES = ("local", "premium")
XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _get_price_type(request):
    price_type = request.GET.get("price_type") or "local"
    return price_type if price_type in VALID_PRICE_TYPES else "local"


def _read_last_trained_timestamp(paths):
    timestamp_path = paths["last_training_timestamp_path"]
    if not os.path.exists(timestamp_path):
        return None
    try:
        with open(timestamp_path, "r") as f:
            return datetime.fromisoformat(f.read().strip())
    except (OSError, ValueError):
        return None


def _dashboard_redirect(price_type, status, message):
    if price_type not in VALID_PRICE_TYPES:
        price_type = "local"
    query = urlencode(
        {"price_type": price_type, "status": status, "message": message}
    )
    return redirect(f"{reverse('dashboard')}?{query}")


def home(request):
    price_type = _get_price_type(request)
    paths = get_model_paths(price_type)

    last_trained_timestamp = _read_last_trained_timestamp(paths)

    # Get model training date range
    training_date_range = None
    if os.path.exists(paths["df_transformed_path"]):
        try:
            df_transformed = joblib.load(paths["df_transformed_path"])
            if not df_transformed.empty and "Date" in df_transformed.columns:
                min_d = df_transformed["Date"].min()
                max_d = df_transformed["Date"].max()
                min_date = f"{min_d.day} {min_d.strftime('%b %Y')}"
                max_date = f"{max_d.day} {max_d.strftime('%b %Y')}"
                training_date_range = f"{min_date} to {max_date}"
        except Exception:
            pass

    # Get RMSE and MAPE values
    rmse = None
    mape = None
    if os.path.exists(paths["evaluation_metrics_path"]):
        try:
            evaluation_metrics = joblib.load(paths["evaluation_metrics_path"])
            overall_metrics = evaluation_metrics.get("overall", {})
            rmse = overall_metrics.get("RMSE")
            mape = overall_metrics.get("MAPE")
        except Exception:
            pass

    context = {
        "last_trained_timestamp": last_trained_timestamp,
        "training_date_range": training_date_range,
        "rmse": rmse,
        "mape": mape,
        "price_type": price_type,
    }
    return render(request, "home.html", context)


def login_view(request):
    if request.method == "POST":
        is_ajax = (
            request.headers.get("x-requested-with") == "XMLHttpRequest"
            or request.content_type == "application/json"
            or "application/json" in request.headers.get("Accept", "")
        )

        username = None
        password = None

        if request.content_type == "application/json" and request.body:
            try:
                body_data = json.loads(request.body)
                username = body_data.get("username")
                password = body_data.get("password")
            except json.JSONDecodeError:
                pass

        if not username:
            username = request.POST.get("username")
            password = request.POST.get("password")

        user = authenticate(request, username=username, password=password)
        if user is not None:
            login(request, user)
            if is_ajax:
                return JsonResponse(
                    {"success": True, "redirect_url": reverse("dashboard")}
                )
            return redirect("dashboard")
        if is_ajax:
            return JsonResponse(
                {"success": False, "error": "Invalid username or password."},
                status=400,
            )
        return redirect("/?status=error&message=Invalid+username+or+password")

    if request.user.is_authenticated:
        return redirect("dashboard")
    return redirect("home")


@require_POST
def logout_view(request):
    logout(request)
    return redirect("home")


def dashboard_view(request):
    if not request.user.is_authenticated:
        return redirect("home")

    if request.method == "POST" and "excel_file" in request.FILES:
        file = request.FILES["excel_file"]
        price_type_from_form = request.POST.get("price_type", "local")
        if price_type_from_form not in VALID_PRICE_TYPES:
            price_type_from_form = "local"

        redirect_status = "success"
        redirect_message = "Dataset uploaded successfully!"

        try:
            UploadedFile.objects.create(
                file=file, price_type=price_type_from_form
            )
        except Exception as e:
            print(f"Error uploading file: {e}")
            redirect_status = "error"
            redirect_message = f"Failed to upload dataset: {e}"

        return _dashboard_redirect(
            price_type_from_form, redirect_status, redirect_message
        )

    price_type = _get_price_type(request)
    paths = get_model_paths(price_type)
    uploaded_files_list = UploadedFile.objects.filter(
        price_type=price_type
    ).order_by("-upload_date")

    paginator = Paginator(uploaded_files_list, 10)
    page_number = request.GET.get("page")
    page_obj = paginator.get_page(page_number)

    context = {
        "uploaded_files": page_obj,
        "last_trained_timestamp": _read_last_trained_timestamp(paths),
        "price_type": price_type,
    }

    return render(request, "dashboard.html", context)


@login_required(login_url="home")
def download_file(request, file_id):
    uploaded_file = get_object_or_404(UploadedFile, pk=file_id)
    file_path = uploaded_file.file.path

    if not os.path.exists(file_path):
        raise Http404
    return FileResponse(
        open(file_path, "rb"),
        as_attachment=False,
        filename=os.path.basename(file_path),
        content_type=XLSX_CONTENT_TYPE,
    )


@login_required(login_url="home")
@require_POST
def delete_file(request, file_id):
    price_type = request.POST.get("price_type", "local")
    try:
        uploaded_file = get_object_or_404(UploadedFile, pk=file_id)
        file_name = uploaded_file.name
        uploaded_file.delete()
        message = f"Dataset '{file_name}' deleted successfully."
        status = "success"
    except Exception as e:
        message = f"Error deleting file: {e}"
        status = "error"

    return _dashboard_redirect(price_type, status, message)
