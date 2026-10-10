from django.test import TestCase, Client
from django.urls import reverse
from django.contrib.auth.models import User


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

    def test_logout_redirects_to_home(self):
        self.client.login(username=self.username, password=self.password)
        response = self.client.get(reverse("logout"))
        self.assertRedirects(response, reverse("home"))

    def test_dashboard_unauthenticated_redirects_to_home(self):
        response = self.client.get(reverse("dashboard"))
        self.assertRedirects(response, reverse("home"))
