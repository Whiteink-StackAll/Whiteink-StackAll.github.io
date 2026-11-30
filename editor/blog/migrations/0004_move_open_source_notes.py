from django.db import migrations


def move_notes(apps, schema_editor, reverse=False):
    article = apps.get_model('blog', 'Article')
    posts = article.objects.using(schema_editor.connection.alias)
    old = '计算机知识/开源学习随记.md'
    new = '计算机知识/开源学习随记/开源学习随记.md'
    if reverse:
        old, new = new, old
    if not posts.filter(source_path=new).exists():
        posts.filter(source_path=old).update(source_path=new)


def restore_notes(apps, schema_editor):
    move_notes(apps, schema_editor, reverse=True)


class Migration(migrations.Migration):
    dependencies = [('blog', '0003_sync_article_sources')]
    operations = [migrations.RunPython(move_notes, restore_notes)]
