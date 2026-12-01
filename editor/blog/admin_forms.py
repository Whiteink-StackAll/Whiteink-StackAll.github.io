from django import forms

from .folder_sections import folder_groups, folder_sections, section_label
from .models import Article, Category, PinnedPost
from .publishing import source_section


class ArticleCategoryChoice(forms.ModelChoiceField):
    def label_from_instance(self, category):
        if category.parent_category_id:
            return f'{category.parent_category.name} / {category.name}'
        return category.name


class ArticleForm(forms.ModelForm):
    category_section = forms.ChoiceField(
        label='目录子分类', required=False,
        help_text='选择当前分类中的目录，或留在该分类首页。',
    )
    pinned = forms.BooleanField(label='置顶', required=False, help_text='已发布文章在导出后显示在置顶区。')

    class Meta:
        model = Article
        fields = '__all__'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if 'category' not in self.fields or 'category_section' not in self.fields:
            return
        by_id = folder_groups()
        choices = [('', '分类首页')]
        for category in self.fields['category'].queryset.filter(public_id__in=by_id):
            sections = folder_sections(category, by_id[category.public_id])
            if self.instance.category_id == category.pk:
                current = self.instance.section
                if current is None:
                    current = source_section(self.instance.source_path, by_id[category.public_id])
                if current:
                    sections.setdefault(current, {})
                    self.initial['category_section'] = f'{category.pk}:{current}'
            choices.extend((f'{category.pk}:{path}', section_label(path, sections)) for path in sections)
        self.fields['category_section'].choices = choices
        source = self.instance.source_path
        self.initial['pinned'] = (
            PinnedPost.objects.filter(source_path=source).exists() if source else self.instance.pin_on_publish
        )

    def clean(self):
        cleaned = super().clean()
        section = cleaned.get('category_section')
        category = cleaned.get('category')
        if section and (not category or not section.startswith(f'{category.pk}:')):
            self.add_error('category_section', '请选择所选分类下的子分类。')
        return cleaned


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


class FolderSectionForm(forms.Form):
    path = forms.CharField(widget=forms.HiddenInput)
    label = forms.CharField(label='显示名称', max_length=120)
    description = forms.CharField(label='简介', max_length=250, required=False)
    index = forms.IntegerField(label='排序', min_value=0, max_value=9999)
