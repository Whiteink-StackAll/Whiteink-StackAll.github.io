"""Local, SQLite configuration for the White Ink DjangoBlog editor."""
import os
import secrets
from pathlib import Path

EDITOR = Path(__file__).resolve().parents[1]
SITE = EDITOR.parent
STATE = Path(os.environ.get('WHITE_INK_STATE', SITE / '.white-ink')).resolve()
STATE.mkdir(parents=True, exist_ok=True)
SECRET_FILE = STATE / 'secret'
try:
    with SECRET_FILE.open('x', encoding='utf-8') as handle:
        handle.write(secrets.token_urlsafe(48))
except FileExistsError:
    pass
SECRET_KEY = SECRET_FILE.read_text(encoding='utf-8')
DEBUG = True
ALLOWED_HOSTS = ['127.0.0.1', 'localhost']
SITE_ID = 1
INSTALLED_APPS = [
    'django.contrib.admin', 'django.contrib.auth', 'django.contrib.contenttypes',
    'django.contrib.sessions', 'django.contrib.messages', 'django.contrib.staticfiles',
    'django.contrib.sites', 'mdeditor', 'blog',
]
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]
ROOT_URLCONF = 'djangoblog.urls'
TEMPLATES = [{
    'BACKEND': 'django.template.backends.django.DjangoTemplates',
    'APP_DIRS': True,
    'OPTIONS': {'context_processors': [
        'django.template.context_processors.request',
        'django.contrib.auth.context_processors.auth',
        'django.contrib.messages.context_processors.messages',
    ]},
}]
DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': STATE / 'editor.sqlite3'}}
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]
STATIC_URL = '/static/'
MEDIA_ROOT = SITE / 'media' / 'editor'
MEDIA_URL = '/media/editor/'
MDEDITOR_CONFIGS = {'default': {
    'width': '100%', 'height': 620,
    'toolbar': ['bold', 'italic', 'h2', 'h3', 'quote', 'list-ul', 'list-ol',
                'link', 'image', 'code', 'code-block', 'watch', 'preview', 'fullscreen'],
    'image_folder': 'images',
    'upload_image_formats': ['jpg', 'jpeg', 'png', 'gif', 'webp'],
}}
LANGUAGE_CODE = 'zh-hans'
TIME_ZONE = 'Asia/Shanghai'
USE_TZ = True
DEFAULT_AUTO_FIELD = 'django.db.models.AutoField'
