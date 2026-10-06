run-server: python manage.py runserver 0.0.0.0:$PORT
web: gunicorn sugar.wsgi:application --bind 0.0.0.0:$PORT --workers 2 --timeout 120
worker: python manage.py qcluster
tailwind: python manage.py tailwind start
