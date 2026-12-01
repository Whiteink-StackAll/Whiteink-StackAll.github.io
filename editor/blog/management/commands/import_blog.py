import json
from datetime import datetime
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from blog.models import Article, Category, Links, PinnedPost
from blog.publishing import ABOUT_PATH, UNCATEGORIZED_FOLDER, digest, legacy_category, parse_post


class Command(BaseCommand):
    help = '把仓库已有内容导入 DjangoBlog。已存在的编辑记录会保留。'

    def add_arguments(self, parser):
        parser.add_argument('--author', required=True, help='本地管理员用户名')

    @transaction.atomic
    def handle(self, *args, **options):
        try:
            author = get_user_model().objects.get(username=options['author'])
        except get_user_model().DoesNotExist as exc:
            raise CommandError('找不到作者，请先运行 createsuperuser。') from exc
        site = settings.SITE
        config = json.loads((site / 'site/settings.json').read_text(encoding='utf-8'))
        dates = json.loads((site / 'site/post-dates.json').read_text(encoding='utf-8'))
        groups = {}
        created_ids = set()
        for order, group in enumerate(config['categories']):
            category, created = Category.objects.get_or_create(public_id=group['id'], defaults={
                'name': group['label'], 'source_folder': group['folder'],
                'description': group.get('description', ''), 'glyph': group.get('glyph', '◇'),
                'pdf_only': group.get('pdf', False), 'index': (len(config['categories']) - order) * 10,
                'legacy_source': group.get('legacySource', ''),
            })
            groups[group['id']] = category
            if created:
                created_ids.add(group['id'])
        for group in config['categories']:
            if group.get('parent') and group['id'] in created_ids:
                category = groups[group['id']]
                category.parent_category = groups[group['parent']]
                category.save(update_fields=['parent_category'])

        count = 0
        source = site / 'site/content'
        folders = [(category.source_folder, category) for category in groups.values() if not category.pdf_only]
        placements = config.get('postPlacement', {})
        legacy_groups = {group.legacy_source: group for group in groups.values() if group.legacy_source}
        for folder, category in [*folders, (UNCATEGORIZED_FOLDER, None)]:
            for file in (source / folder).rglob('*.md'):
                relative = file.relative_to(source).as_posix()
                placement = placements.get(relative)
                selected_category = (
                    groups.get(placement['category']) if placement else legacy_category(relative, legacy_groups) or category
                )
                title, body = parse_post(file)
                modified = datetime.fromisoformat(dates[relative]) if relative in dates else timezone.now()
                if timezone.is_naive(modified):
                    modified = timezone.make_aware(modified)
                _, created = Article.objects.get_or_create(source_path=relative, defaults={
                    'title': title, 'body': body, 'source_digest': digest(title, body),
                    'category': selected_category,
                    'author': author, 'status': 'p', 'comment_status': 'c',
                    'pub_time': modified, 'last_modify_time': modified,
                })
                count += int(created)

        about = (site / ABOUT_PATH).read_text(encoding='utf-8-sig')
        about_record, created = Article.objects.get_or_create(source_path=ABOUT_PATH, defaults={
            'title': '关于我', 'body': about, 'source_digest': digest('关于我', about),
            'category': None, 'author': author, 'status': 'p', 'comment_status': 'c', 'type': 'p',
        })
        source_about = digest('关于我', about)
        if not created and digest('关于我', about_record.body) == about_record.source_digest != source_about:
            Article.objects.filter(pk=about_record.pk).update(body=about, source_digest=source_about)
        for source_path in config.get('pinnedPosts', []):
            PinnedPost.objects.get_or_create(source_path=source_path)
        sequence = ((Links.objects.order_by('-sequence').values_list('sequence', flat=True).first() or 0) // 10 + 1) * 10
        for friend in config['friendLinks']:
            item, created = Links.objects.get_or_create(name=friend['name'], defaults={
                'link': friend['url'], 'description': friend.get('description', ''),
                'avatar': friend.get('avatar', ''), 'sequence': sequence,
            })
            if not created and not item.avatar and friend.get('avatar'):
                Links.objects.filter(pk=item.pk).update(avatar=friend['avatar'])
            sequence += int(created) * 10
        self.stdout.write(self.style.SUCCESS(f'新增导入 {count} 篇 Markdown；另有独立页面「关于我」。'))
