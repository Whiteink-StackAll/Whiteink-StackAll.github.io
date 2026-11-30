from django.db import migrations


def update_article_sources(apps, schema_editor):
    article = apps.get_model('blog', 'Article')
    category = apps.get_model('blog', 'Category')
    alias = schema_editor.connection.alias
    articles = article.objects.using(alias)
    categories = category.objects.using(alias)

    articles.filter(source_path='site/about.md').update(category_id=None)
    categories.filter(public_id='computing', source_folder='计算机知识学习').update(source_folder='计算机知识')
    old_prefix = '计算机知识学习/'
    for item in articles.filter(source_path__startswith=old_prefix):
        new_path = '计算机知识/' + item.source_path.removeprefix(old_prefix)
        if not articles.filter(source_path=new_path).exists():
            articles.filter(pk=item.pk).update(source_path=new_path)

    if not categories.filter(public_id='ros2').exists():
        categories.filter(public_id='cnblogs', source_folder='旧博客PDF', pdf_only=True).update(
            public_id='ros2', name='ROS2', source_folder='ROS2', pdf_only=False, parent_category_id=None,
            description='通信、节点、工具与建模仿真。',
        )


class Migration(migrations.Migration):
    dependencies = [('blog', '0002_alter_article_category')]
    operations = [migrations.RunPython(update_article_sources, migrations.RunPython.noop)]
