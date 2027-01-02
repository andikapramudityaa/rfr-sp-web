#!/usr/bin/env bash
set -o errexit

# 1. Install dependencies
uv sync

# 2. Install Tailwind dependencies and build CSS
uv run python manage.py tailwind install
uv run python manage.py tailwind build

# 3. Collect Static Files for WhiteNoise
uv run python manage.py collectstatic --no-input

# 4. Apply Database Migrations
uv run python manage.py migrate

# 5. Seed the demo admin user and sample datasets
#    Override credentials with DJANGO_SUPERUSER_USERNAME / DJANGO_SUPERUSER_PASSWORD.
uv run python manage.py seed_demo
