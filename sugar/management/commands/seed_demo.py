import os
import re

import pandas as pd
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import models

from sugar.models import UploadedFile

DATE_RANGE_PATTERN = re.compile(r"_(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})\.xlsx$")


def _date_range_from_filename(path):
    match = DATE_RANGE_PATTERN.search(path.name)
    if match:
        return (
            pd.Timestamp(match.group(1)).date(),
            pd.Timestamp(match.group(2)).date(),
        )
    return None, None


class Command(BaseCommand):
    help = (
        "Seed the demo admin user and register the bundled dataset files so "
        "the dashboard is populated on a fresh checkout."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--username",
            default=os.getenv("DJANGO_SUPERUSER_USERNAME", "admin"),
        )
        parser.add_argument(
            "--password",
            default=os.getenv("DJANGO_SUPERUSER_PASSWORD", "admin"),
        )
        parser.add_argument(
            "--email",
            default=os.getenv("DJANGO_SUPERUSER_EMAIL", "admin@example.com"),
        )

    def handle(self, *args, **options):
        User = get_user_model()
        username = options["username"]
        if not User.objects.filter(username=username).exists():
            User.objects.create_superuser(
                username, options["email"], options["password"]
            )
            self.stdout.write(
                self.style.SUCCESS(
                    f"Demo superuser created: {username} / {options['password']}"
                )
            )
        else:
            self.stdout.write(f"Superuser '{username}' already exists.")

        datasets_root = settings.BASE_DIR / "rfr_model" / "datasets"
        created = 0
        for price_type in ("local", "premium"):
            folder = datasets_root / price_type
            if not folder.exists():
                continue
            for path in sorted(folder.glob("*.xlsx")):
                relative_name = f"{price_type}/{path.name}"
                if UploadedFile.objects.filter(file=relative_name).exists():
                    continue
                start_date, end_date = _date_range_from_filename(path)
                dataset = UploadedFile(
                    price_type=price_type,
                    start_date=start_date,
                    end_date=end_date,
                )
                dataset.file.name = relative_name
                # Save the DB row directly so the bundled file is registered
                # as-is instead of being rewritten through storage.
                models.Model.save(dataset)
                created += 1

        self.stdout.write(
            self.style.SUCCESS(f"Seed complete: {created} dataset record(s) added.")
        )
