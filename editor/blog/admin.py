import json

from django import forms
from django.conf import settings
from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import path
from django.utils.timezone import now

from .models import Article, Category, Links, PinnedPost

admin.site.site_header = '白墨阁 · DjangoBlog'
admin.site.site_title = '白墨阁编辑后台'
admin.site.index_title = '内容管理'
admin.site.site_url = '/'


@admin.register(Article)
class ArticleAdmin(admin.ModelAdmin):
    view_on_site = False
    list_display = ('title', 'category', 'status', 'last_modify_time')
    list_filter = ('status', 'category', 'type')
    search_fields = ('title', 'body')
    list_select_related = ('category',)
    fields = ('title', 'category', 'status', 'body', 'source_path')
    readonly_fields = ('source_path',)
    actions = ('pin_selected', 'unpin_selected')

    @admin.action(permissions=['change'], description='置顶所选已发布文章')
    def pin_selected(self, request, queryset):
        sources = queryset.filter(status='p', type='a', source_path__isnull=False).values_list('source_path', flat=True)
        added = 0
        for source in sources:
            if source:
                _, created = PinnedPost.objects.get_or_create(source_path=source)
                added += int(created)
        self.message_user(request, f'新增置顶 {added} 篇。导出并发布后生效。')

    @admin.action(permissions=['change'], description='取消置顶所选文章')
    def unpin_selected(self, request, queryset):
        removed, _ = PinnedPost.objects.filter(source_path__in=queryset.values('source_path')).delete()
        self.message_user(request, f'已取消置顶 {removed} 篇。导出并发布后生效。')


    def get_readonly_fields(self, request, obj=None):
        if obj and obj.source_path:
            return (*self.readonly_fields, 'category', 'status')
        return self.readonly_fields

    def get_form(self, request, obj=None, **kwargs):
        form = super().get_form(request, obj, **kwargs)
        if 'category' in form.base_fields:
            form.base_fields['category'].queryset = Category.objects.filter(pdf_only=False)
        if not obj:
            form.base_fields['status'].initial = 'd'
        return form

    def has_delete_permission(self, request, obj=None):
        return bool(obj and not obj.source_path and super().has_delete_permission(request, obj))

    def save_model(self, request, obj, form, change):
        if not change:
            obj.author = request.user
            obj.comment_status = 'c'
        obj.last_modify_time = now()
        super().save_model(request, obj, form, change)


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    view_on_site = False

    def get_urls(self):
        return [path('reorder/', self.admin_site.admin_view(self.reorder), name='blog_category_reorder'), *super().get_urls()]

    def reorder(self, request):
        if not self.has_change_permission(request):
            raise PermissionDenied
        categories = Category.objects.select_related('parent_category').order_by('-index', 'pk')
        if request.method == 'POST':
            submitted = request.POST.get('order', '').split(',')
            with transaction.atomic():
                locked = categories.select_related(None).select_for_update()
                by_id = {str(row.pk): row for row in locked}
                if set(submitted) != set(by_id) or len(submitted) != len(by_id):
                    self.message_user(request, '分类列表已经变动，请重新排序。', level=messages.ERROR)
                    return redirect('admin:blog_category_reorder')
                ordered = [by_id[key] for key in submitted]
                for rank, row in enumerate(reversed(ordered), start=1):
                    row.index = rank * 10
                Category.objects.bulk_update(ordered, ['index'])
            self.message_user(request, '排序已保存。导出并发布后会在公开页面生效。')
            return redirect('admin:blog_category_changelist')
        return TemplateResponse(request, 'admin/blog/category/reorder.html', {
            **self.admin_site.each_context(request), 'title': '分类排序', 'categories': categories,
            'order': ','.join(str(row.pk) for row in categories),
        })

    list_display = ('name', 'public_id', 'source_folder', 'parent_category', 'pdf_only', 'index')
    fields = ('name', 'public_id', 'source_folder', 'parent_category', 'description', 'glyph', 'index', 'pdf_only')

    def get_readonly_fields(self, request, obj=None):
        return ('public_id', 'source_folder', 'pdf_only') if obj else ()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Links)
class LinksAdmin(admin.ModelAdmin):
    list_display = ('name', 'link', 'sequence', 'is_enable')
    fields = ('name', 'link', 'avatar', 'description', 'sequence', 'is_enable')



class PinnedPostForm(forms.ModelForm):
    source_path = forms.ChoiceField(label='已发布文章', help_text='包含 Markdown 和独立 PDF 博文。')

    class Meta:
        model = PinnedPost
        fields = ['source_path']

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        index = settings.SITE / 'ink/search-index.json'
        choices = {}
        if index.is_file():
            for entry in json.loads(index.read_text(encoding='utf-8')):
                if entry.get('source'):
                    choices[entry['source']] = ' · '.join(filter(None, [entry['category'], entry['title']]))
        if self.instance.source_path and self.instance.source_path not in choices:
            choices[self.instance.source_path] = self.instance.source_path
        self.fields['source_path'].choices = [('', '请选择文章'), *choices.items()]


@admin.register(PinnedPost)
class PinnedPostAdmin(admin.ModelAdmin):
    form = PinnedPostForm
    list_display = ('source_path',)
