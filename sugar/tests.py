import shutil
from datetime import date
from pathlib import Path
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth.models import User
from django.db import models
from django.test import Client, TestCase, override_settings
from django.urls import reverse

from sugar.models import UploadedFile


@override_settings(
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"]
)
class AuthAndModalTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.username = "admin"
        self.password = "password123"
        self.user = User.objects.create_user(
            username=self.username, password=self.password
        )

    def test_home_view_unauthenticated(self):
        response = self.client.get(reverse("home"))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'data-modal-show="login-modal"')
        self.assertContains(response, 'id="login-modal"')

    def test_home_view_authenticated(self):
        self.client.login(username=self.username, password=self.password)
        response = self.client.get(reverse("home"))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, reverse("dashboard"))
        self.assertNotContains(response, 'id="login-modal"')

    def test_login_get_redirects_to_home_when_anonymous(self):
        response = self.client.get(reverse("login"))
        self.assertRedirects(response, reverse("home"))

    def test_login_get_redirects_to_dashboard_when_authenticated(self):
        self.client.login(username=self.username, password=self.password)
        response = self.client.get(reverse("login"))
        self.assertRedirects(response, reverse("dashboard"))

    def test_login_ajax_success(self):
        response = self.client.post(
            reverse("login"),
            {"username": self.username, "password": self.password},
            HTTP_X_REQUESTED_WITH="XMLHttpRequest",
        )
        self.assertEqual(response.status_code, 200)
        json_data = response.json()
        self.assertTrue(json_data["success"])
        self.assertEqual(json_data["redirect_url"], "/dashboard/")

    def test_login_ajax_failure(self):
        response = self.client.post(
            reverse("login"),
            {"username": self.username, "password": "wrongpassword"},
            HTTP_X_REQUESTED_WITH="XMLHttpRequest",
        )
        self.assertEqual(response.status_code, 400)
        json_data = response.json()
        self.assertFalse(json_data["success"])
        self.assertEqual(json_data["error"], "Invalid username or password.")

    def test_login_form_post_success(self):
        response = self.client.post(
            reverse("login"),
            {"username": self.username, "password": self.password},
        )
        self.assertRedirects(response, reverse("dashboard"))

    def test_login_form_post_failure(self):
        response = self.client.post(
            reverse("login"),
            {"username": self.username, "password": "wrongpassword"},
        )
        self.assertEqual(response.status_code, 302)
        self.assertTrue(response.url.startswith("/?status=error"))

    def test_logout_requires_post(self):
        self.client.login(username=self.username, password=self.password)
        response = self.client.get(reverse("logout"))
        self.assertEqual(response.status_code, 405)

    def test_logout_post_redirects_to_home(self):
        self.client.login(username=self.username, password=self.password)
        response = self.client.post(reverse("logout"))
        self.assertRedirects(response, reverse("home"))
        self.assertFalse(response.wsgi_request.user.is_authenticated)

    def test_dashboard_unauthenticated_redirects_to_home(self):
        response = self.client.get(reverse("dashboard"))
        self.assertRedirects(response, reverse("home"))


@override_settings(
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"]
)
class DatasetAccessTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("admin", password="password123")
        self.client = Client()

        source = (
            Path(settings.BASE_DIR)
            / "rfr_model"
            / "datasets"
            / "local"
            / "Local_2022-01-03_2022-12-30.xlsx"
        )
        target = (
            Path(settings.BASE_DIR)
            / "rfr_model"
            / "datasets"
            / "local"
            / "_test_dataset.xlsx"
        )
        shutil.copyfile(source, target)
        self.addCleanup(target.unlink, missing_ok=True)

        self.uploaded_file = UploadedFile(
            price_type="local",
            start_date=date(2022, 1, 3),
            end_date=date(2022, 12, 30),
        )
        self.uploaded_file.file.name = "local/_test_dataset.xlsx"
        models.Model.save(self.uploaded_file)

        self.download_url = reverse(
            "download_file", args=[self.uploaded_file.pk]
        )
        self.delete_url = reverse("delete_file", args=[self.uploaded_file.pk])

    def test_download_requires_login(self):
        response = self.client.get(self.download_url)
        self.assertEqual(response.status_code, 302)
        self.assertTrue(response.url.startswith(reverse("home")))

    def test_download_authenticated(self):
        self.client.force_login(self.user)
        response = self.client.get(self.download_url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response["Content-Type"],
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        self.assertIn("_test_dataset.xlsx", response["Content-Disposition"])
        self.assertGreater(sum(len(chunk) for chunk in response.streaming_content), 0)

    def test_delete_requires_login(self):
        response = self.client.post(self.delete_url, {"price_type": "local"})
        self.assertEqual(response.status_code, 302)
        self.assertTrue(response.url.startswith(reverse("home")))
        self.assertTrue(UploadedFile.objects.filter(pk=self.uploaded_file.pk).exists())

    def test_delete_requires_post(self):
        self.client.force_login(self.user)
        response = self.client.get(self.delete_url)
        self.assertEqual(response.status_code, 405)
        self.assertTrue(UploadedFile.objects.filter(pk=self.uploaded_file.pk).exists())

    def test_delete_post_removes_record_and_file(self):
        self.client.force_login(self.user)
        response = self.client.post(self.delete_url, {"price_type": "premium"})
        self.assertEqual(response.status_code, 302)
        self.assertIn("price_type=premium", response.url)
        self.assertFalse(UploadedFile.objects.filter(pk=self.uploaded_file.pk).exists())
        file_path = Path(settings.BASE_DIR) / "rfr_model" / "datasets" / "local" / "_test_dataset.xlsx"
        self.assertFalse(file_path.exists())


@override_settings(
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"]
)
class PredictionAndTrainingApiTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("admin", password="password123")
        self.client = Client()

    def test_prediction_results_invalid_price_type(self):
        response = self.client.get(reverse("prediction_results"), {"price_type": "brown"})
        self.assertEqual(response.status_code, 400)

    def test_prediction_results_invalid_province(self):
        response = self.client.get(
            reverse("prediction_results"),
            {"price_type": "local", "province": "Atlantis"},
        )
        self.assertEqual(response.status_code, 400)

    def test_prediction_results_returns_forecast_payload(self):
        response = self.client.get(
            reverse("prediction_results"),
            {"price_type": "local", "province": "All"},
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        for key in (
            "forecast_table",
            "evaluation_metrics",
            "combined_plot_data",
            "eval_plot_line_data",
            "provinces",
            "latest_predicted_price",
        ):
            self.assertIn(key, payload)
        self.assertNotIn("debug_metrics_path", payload)
        self.assertIn("All", payload["provinces"])

    def test_prediction_table_returns_html(self):
        response = self.client.get(
            reverse("prediction_table"),
            {"price_type": "local", "province": "All"},
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("<table", payload["forecast_table"])
        self.assertIsNotNone(payload["highest_prediction"])
        self.assertIsNotNone(payload["lowest_prediction"])

    def test_start_training_requires_authentication(self):
        response = self.client.post(
            reverse("start_training"),
            data='{"price_type": "local"}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)

    def test_start_training_invalid_price_type(self):
        self.client.force_login(self.user)
        response = self.client.post(
            reverse("start_training"),
            data='{"price_type": "brown"}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    @patch("rfr_model.views.async_task")
    def test_start_training_queues_task(self, mock_async_task):
        self.client.force_login(self.user)
        response = self.client.post(
            reverse("start_training"),
            data='{"price_type": "local"}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 202)
        mock_async_task.assert_called_once()
        self.assertEqual(mock_async_task.call_args.args[1], "local")


@override_settings(
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"]
)
class SeedDemoCommandTests(TestCase):
    def test_seed_demo_creates_user_and_datasets_idempotently(self):
        from django.core.management import call_command

        call_command("seed_demo", username="demo", password="demopass")
        call_command("seed_demo", username="demo", password="demopass")

        self.assertTrue(User.objects.filter(username="demo").exists())
        self.assertEqual(
            UploadedFile.objects.filter(price_type="local").count(), 5
        )
        self.assertEqual(
            UploadedFile.objects.filter(price_type="premium").count(), 5
        )
        dataset = UploadedFile.objects.filter(price_type="premium").order_by(
            "start_date"
        ).first()
        self.assertEqual(str(dataset.start_date), "2022-01-03")
        self.assertEqual(str(dataset.end_date), "2022-12-30")
