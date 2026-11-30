from django.contrib import admin
from django.utils.timezone import now

from .models import Article, Category, Links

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
    list_display = ('name', 'public_id', 'source_folder', 'parent_category', 'pdf_only', 'index')
    fields = ('name', 'public_id', 'source_folder', 'parent_category', 'description', 'glyph', 'index', 'pdf_only')

    def get_readonly_fields(self, request, obj=None):
        return ('public_id', 'source_folder', 'pdf_only') if obj else ()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Links)
class LinksAdmin(admin.ModelAdmin):
    list_display = ('name', 'link', 'sequence', 'is_enable')
    fields = ('name', 'link', 'description', 'sequence', 'is_enable')
