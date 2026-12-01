from django.db import migrations, models


SECTIONS = (
    ('vision-2025', '2025赛季旧代码'),
    ('vision-3d', '三维视觉'),
    ('vision-ballistics', '弹道解算'),
    ('vision-filters', '滤波器、观测器与预测器'),
)


def unify_sections(apps, schema_editor):
    alias = schema_editor.connection.alias
    categories = apps.get_model('blog', 'Category').objects.using(alias)
    articles = apps.get_model('blog', 'Article').objects.using(alias)
    parent = categories.filter(public_id='vision').first()
    if not parent:
        return
    metadata = parent.folder_sections or {}
    for offset, (public_id, path) in enumerate(SECTIONS):
        legacy_source = f'{parent.source_folder}/{path}'
        fields = metadata.get(path, {})
        label = fields.get('label', path)
        child = categories.filter(parent_category=parent, name=label).first()
        if child:
            categories.filter(pk=child.pk).update(legacy_source=legacy_source)
        else:
            if categories.filter(name=label).exists():
                label = f'{label}（视觉）'
            child = categories.create(
                name=label, public_id=public_id, source_folder=public_id,
                parent_category=parent, legacy_source=legacy_source,
                description=fields.get('description', ''), glyph=parent.glyph,
                index=fields.get('index') or -offset,
            )
        articles.filter(category=parent, section=path).update(category=child)
        articles.filter(category=parent, section__startswith=path + '/').update(category=child)
        articles.filter(category=parent, section__isnull=True, source_path__startswith=legacy_source + '/').update(category=child)


class Migration(migrations.Migration):
    dependencies = [('blog', '0008_category_folder_sections')]
    operations = [
        migrations.AlterField(
            model_name='category', name='name',
            field=models.CharField(max_length=120, unique=True, verbose_name='category name'),
        ),
        migrations.AddField(
            model_name='category', name='legacy_source',
            field=models.CharField(blank=True, editable=False, max_length=500),
        ),
        migrations.RunPython(unify_sections),
        migrations.RemoveField(model_name='article', name='section'),
        migrations.RemoveField(model_name='category', name='folder_sections'),
    ]
