from django.db import migrations


def align_initial_order(apps, schema_editor):
    category = apps.get_model('blog', 'Category')
    categories = category.objects.using(schema_editor.connection.alias)
    public_order = ['algorithms', 'computing', 'navigation', 'ros2', 'opencv', 'vision', 'control', 'deep-learning']
    old_defaults = dict(zip(public_order, [40, 30, 20, 10, 40, 30, 20, 10]))
    if dict(categories.values_list('public_id', 'index')) != old_defaults:
        return
    for rank, public_id in enumerate(reversed(public_order), start=1):
        categories.filter(public_id=public_id).update(index=rank * 10)


class Migration(migrations.Migration):
    dependencies = [('blog', '0005_pinnedpost_links_avatar')]
    operations = [migrations.RunPython(align_initial_order, migrations.RunPython.noop)]
