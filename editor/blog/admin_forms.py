from urllib.parse import quote

from django import forms

from .models import Article, Category, PinnedPost
from .publishing import ABOUT_PATH


class ArticleCategoryChoice(forms.ModelChoiceField):
    def label_from_instance(self, category):
        if category.parent_category_id:
            return f'{category.parent_category.name} / {category.name}'
        return category.name


class ArticleForm(forms.ModelForm):
    pinned = forms.BooleanField(label='置顶', required=False, help_text='已发布文章在导出后显示在置顶区。')

    class Meta:
        model = Article
        fields = '__all__'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        source_dir, _, _ = (self.instance.source_path or '').rpartition('/')
        if source_dir and self.instance.source_path != ABOUT_PATH and 'body' in self.fields:
            self.fields['body'].widget.attrs['data-markdown-media-base'] = f'/media/{quote(source_dir)}/'
        if 'pinned' not in self.fields:
            return
        source = self.instance.source_path
        self.initial['pinned'] = (
            PinnedPost.objects.filter(source_path=source).exists() if source else self.instance.pin_on_publish
        )

class CategoryForm(forms.ModelForm):
    class Meta:
        model = Category
        fields = '__all__'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        field = self.fields['parent_category']
        field.queryset = field.queryset.filter(parent_category__isnull=True).exclude(pk=self.instance.pk)
        field.help_text = '留空建立主分类，或选择主分类建立子分类。'

    def clean_parent_category(self):
        parent = self.cleaned_data['parent_category']
        if parent and self.instance.pk and self.instance.category_set.exists():
            raise forms.ValidationError('请先移走下属分类，再把此分类设为子分类。')
        return parent
