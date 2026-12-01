import json

from django.conf import settings
from django.contrib import admin
from django.contrib.admin.views.decorators import staff_member_required
from django.http import Http404, JsonResponse
from django.urls import include, path
from django.views.static import serve
from mdeditor.views import UploadView

from blog.folder_import import IMAGE_SUFFIXES, MEDIA_PREFIX
from blog.publishing import inside


class EditorImageUpload(UploadView):
    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        payload = json.loads(response.content)
        # mdeditor builds the public URL with os.path.join on Windows.
        payload['url'] = payload['url'].replace(chr(92), '/')
        return JsonResponse(payload, status=response.status_code)


def preview(request, path=''):
    if any(part in {'.', '..'} for part in path.split('/')):
        raise Http404
    if path and path not in {'index.html', 'favicon.ico', '404.html'}:
        if path.split('/')[0] not in {'archives', 'about', 'friends', 'search', 'topics', 'posts', 'media', 'ink'}:
            raise Http404
    if not path or path.endswith('/'):
        path += 'index.html'
    if path.startswith(MEDIA_PREFIX.lstrip('/')):
        relative = path.removeprefix(MEDIA_PREFIX.lstrip('/'))
        try:
            published = inside(settings.SITE, path)
            staged = inside(settings.STATE / 'imports', relative)
        except ValueError as error:
            raise Http404 from error
        if (
            not published.is_file() and request.user.is_active and request.user.is_staff
            and staged.suffix.lower() in IMAGE_SUFFIXES
        ):
            return serve(request, relative, document_root=settings.STATE / 'imports')
    return serve(request, path, document_root=settings.SITE)


urlpatterns = [
    path('admin/', admin.site.urls),
    path('mdeditor/', include(([
        path('uploads/', staff_member_required(EditorImageUpload.as_view()), name='uploads'),
    ], 'mdeditor'), namespace='mdeditor')),
    path('', preview, name='white-ink-preview'),
    path('<path:path>', preview),
]
