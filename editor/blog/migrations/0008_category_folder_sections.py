from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('blog', '0007_article_section_pin_on_publish')]

    operations = [
        migrations.AddField(
            model_name='category', name='folder_sections',
            field=models.JSONField(blank=True, editable=False, null=True),
        ),
    ]
