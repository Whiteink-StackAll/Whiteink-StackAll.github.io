from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('blog', '0006_align_initial_category_order')]

    operations = [
        migrations.AddField(
            model_name='article', name='section',
            field=models.CharField(blank=True, max_length=500, null=True),
        ),
        migrations.AddField(
            model_name='article', name='pin_on_publish',
            field=models.BooleanField(default=False, editable=False),
        ),
    ]
