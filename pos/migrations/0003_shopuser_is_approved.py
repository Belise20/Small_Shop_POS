from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('pos', '0002_ensure_pos_tables'),
    ]

    operations = [
        migrations.AddField(
            model_name='shopuser',
            name='is_approved',
            field=models.BooleanField(default=False),
        ),
    ]
