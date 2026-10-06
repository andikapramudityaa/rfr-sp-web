#!/usr/bin/env bash
set -o errexit

# 1. Install dependencies
uv sync

# 2. Build Tailwind CSS
uv run python manage.py tailwind build

# 3. Collect Static Files for WhiteNoise
uv run python manage.py collectstatic --no-input

# 4. Apply Database Migrations
uv run python manage.py migrate

# 5. Seed default admin if it doesn't exist (Optional, for demo access)
uv run python manage.py shell -c "
from django.contrib.auth.models import User
if not User.objects.filter(username='admin').exists():
    User.objects.create_superuser('admin', 'admin@example.com', 'admin')
    print('Superuser admin created: admin')
"
