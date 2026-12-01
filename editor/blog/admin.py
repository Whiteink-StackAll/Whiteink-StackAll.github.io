import json

from django import forms
from django.conf import settings
from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.http import Http404, HttpResponseNotAllowed, JsonResponse
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils.html import format_html
from django.utils.timezone import now

from .admin_forms import ArticleCategoryChoice, ArticleForm, CategoryForm, FolderSectionForm
from .folder_import import stage_folder
from .folder_sections import folder_groups, folder_sections, section_label
from .models import Article, Category, Links, PinnedPost

admin.site.site_header = '白墨阁 · DjangoBlog'
admin.site.site_title = '白墨阁编辑后台'
admin.site.index_title = '内容管理'
admin.site.site_url = '/'


@admin.register(Article)
class ArticleAdmin(admin.ModelAdmin):
    form = ArticleForm
    view_on_site = False
    list_display = ('title', 'category', 'status', 'last_modify_time')
    list_filter = ('status', 'category', 'type')
    search_fields = ('title', 'body')
    list_select_related = ('category',)
    fields = ('title', 'category', 'category_section', 'status', 'pinned', 'body', 'source_path')
    readonly_fields = ('source_path',)
    actions = ('pin_selected', 'unpin_selected')

    def get_urls(self):
        upload = self.admin_site.admin_view(self.import_folder)
        return [
            path('import-folder/', upload, name='blog_article_import_folder_add'),
            path('<int:article_id>/import-folder/', upload, name='blog_article_import_folder_change'),
            *super().get_urls(),
        ]

    def import_folder(self, request, article_id=None):
        if request.method != 'POST':
            return HttpResponseNotAllowed(['POST'])
        article = None
        if article_id is None:
            allowed = self.has_add_permission(request)
        else:
            article = self.get_object(request, article_id)
            if article is None:
                raise Http404
            allowed = self.has_change_permission(request, article)
        if not allowed:
            raise PermissionDenied
        try:
            result = stage_folder(
                request.POST.getlist('paths'), request.FILES.getlist('files'),
                is_page=bool(article and article.type == 'p'),
            )
        except ValidationError as error:
            return JsonResponse({'error': error.messages[0]}, status=400)
        return JsonResponse(result)

    def render_change_form(self, request, context, add=False, change=False, form_url='', obj=None):
        if add or (obj and self.has_change_permission(request, obj)):
            route = 'admin:blog_article_import_folder_change' if obj else 'admin:blog_article_import_folder_add'
            context['folder_import_url'] = reverse(route, args=[obj.pk] if obj else [])
        return super().render_change_form(request, context, add, change, form_url, obj)

    @admin.action(permissions=['change'], description='置顶所选已发布文章')
    def pin_selected(self, request, queryset):
        articles = queryset.filter(status='p', type='a')
        added = articles.filter(source_path__isnull=True, pin_on_publish=False).update(pin_on_publish=True)
        sources = articles.exclude(source_path__isnull=True).values_list('source_path', flat=True)
        for source in sources:
            if source:
                _, created = PinnedPost.objects.get_or_create(source_path=source)
                added += int(created)
        self.message_user(request, f'新增置顶 {added} 篇。导出并发布后生效。')

    @admin.action(permissions=['change'], description='取消置顶所选文章')
    def unpin_selected(self, request, queryset):
        removed, _ = PinnedPost.objects.filter(source_path__in=queryset.values('source_path')).delete()
        pending = queryset.filter(pin_on_publish=True).update(pin_on_publish=False)
        self.message_user(request, f'已取消置顶 {removed + pending} 篇。导出并发布后生效。')

    def get_fields(self, request, obj=None):
        if obj and obj.type == 'p':
            return ('title', 'status', 'body', 'source_path')
        return self.fields

    def get_readonly_fields(self, request, obj=None):
        if obj and obj.source_path:
            return (*self.readonly_fields, 'status')
        return self.readonly_fields

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        if db_field.name == 'category':
            kwargs.update(
                queryset=Category.objects.filter(pdf_only=False).select_related('parent_category'),
                form_class=ArticleCategoryChoice,
                label='分类',
            )
        return super().formfield_for_foreignkey(db_field, request, **kwargs)

    def get_form(self, request, obj=None, **kwargs):
        form = super().get_form(request, obj, **kwargs)
        if 'body' in form.base_fields:
            form.base_fields['body'].strip = False
        if not obj:
            form.base_fields['status'].initial = 'd'
        return form

    def has_delete_permission(self, request, obj=None):
        return bool(obj and not obj.source_path and super().has_delete_permission(request, obj))

    def save_model(self, request, obj, form, change):
        if not change:
            obj.author = request.user
            obj.comment_status = 'c'
        if obj.type == 'a':
            obj.section = form.cleaned_data['category_section'].partition(':')[2]
            if not obj.source_path:
                obj.pin_on_publish = form.cleaned_data['pinned']
        obj.last_modify_time = now()
        super().save_model(request, obj, form, change)
        if obj.type == 'a' and obj.source_path:
            if form.cleaned_data['pinned']:
                PinnedPost.objects.get_or_create(source_path=obj.source_path)
            else:
                PinnedPost.objects.filter(source_path=obj.source_path).delete()


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    form = CategoryForm
    view_on_site = False

    def get_urls(self):
        return [
            path('reorder/', self.admin_site.admin_view(self.reorder), name='blog_category_reorder'),
            path('<int:category_id>/sections/', self.admin_site.admin_view(self.edit_sections), name='blog_category_sections'),
            *super().get_urls(),
        ]

    def edit_sections(self, request, category_id):
        category = self.get_object(request, category_id)
        if category is None:
            raise Http404
        if not self.has_change_permission(request, category):
            raise PermissionDenied
        group = folder_groups().get(category.public_id)
        if group is None:
            raise Http404
        sections = folder_sections(category, group)
        initial = [{'path': path, **fields} for path, fields in sections.items()]
        formset_class = forms.formset_factory(
            FolderSectionForm, extra=0, min_num=len(initial), max_num=len(initial),
            validate_min=True, validate_max=True,
        )
        formset = formset_class(request.POST if request.method == 'POST' else None, initial=initial)
        if request.method == 'POST' and formset.is_valid():
            submitted = {row['path']: row for row in formset.cleaned_data}
            if submitted.keys() == sections.keys():
                metadata = {}
                for path, row in submitted.items():
                    if row['label'] != path.rsplit('/', 1)[-1] or row['description'] or row['index']:
                        metadata[path] = {key: row[key] for key in ('label', 'description', 'index')}
                Category.objects.filter(pk=category.pk).update(folder_sections=metadata)
                self.message_user(request, '子分类已保存。导出并构建后，公开站会应用这些设置。')
                return redirect('admin:blog_category_sections', category_id)
            self.message_user(request, '目录已变动，请重新打开此页面后保存。', level=messages.ERROR)
        return TemplateResponse(request, 'admin/blog/category/sections.html', {
            **self.admin_site.each_context(request), 'title': f'{category.name} · 目录子分类',
            'opts': self.model._meta, 'category': category, 'formset': formset,
        })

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

    list_display = ('name', 'public_id', 'source_folder', 'parent_category', 'directory_subcategories', 'pdf_only', 'index')
    fields = ('name', 'public_id', 'source_folder', 'parent_category', 'description', 'glyph', 'index', 'pdf_only')

    @admin.display(description='目录子分类')
    def directory_subcategories(self, category):
        group = folder_groups().get(category.public_id)
        if not group:
            return None
        sections = folder_sections(category, group)
        if not sections:
            return None
        url = reverse('admin:blog_category_sections', args=[category.pk])
        return format_html('<a href="{}">{}</a>', url, '、'.join(section_label(path, sections) for path in sections))

    def get_fields(self, request, obj=None):
        if obj and obj.public_id in folder_groups():
            return (*self.fields, 'directory_subcategories')
        return self.fields

    def get_readonly_fields(self, request, obj=None):
        return ('public_id', 'source_folder', 'pdf_only', 'directory_subcategories') if obj else ()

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
