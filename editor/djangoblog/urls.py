import json

from django.conf import settings
from django.contrib import admin
from django.contrib.admin.views.decorators import staff_member_required
from django.http import Http404, JsonResponse
from django.urls import include, path
from django.views.static import serve
from mdeditor.views import UploadView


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
    return serve(request, path, document_root=settings.SITE)


urlpatterns = [
    path('admin/', admin.site.urls),
    path('mdeditor/', include(([
        path('uploads/', staff_member_required(EditorImageUpload.as_view()), name='uploads'),
    ], 'mdeditor'), namespace='mdeditor')),
    path('', preview, name='white-ink-preview'),
    path('<path:path>', preview),
]
