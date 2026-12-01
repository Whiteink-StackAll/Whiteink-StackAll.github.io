import json

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils.text import slugify

from blog.folder_import import publish_imported_images
from blog.models import Article, Category, Links, PinnedPost
from blog.publishing import ABOUT_PATH, UNCATEGORIZED_FOLDER, digest, inside, parse_post, safe_component, source_section, write_text


class Command(BaseCommand):
    help = '把 DjangoBlog 已发布记录导出到 Git 中的 Markdown 和站点配置。'

    @transaction.atomic
    def handle(self, *args, **options):
        root = settings.SITE
        files = root / 'site/content'
        config_file = root / 'site/settings.json'
        dates_file = root / 'site/post-dates.json'
        config = json.loads(config_file.read_text(encoding='utf-8'))
        dates = json.loads(dates_file.read_text(encoding='utf-8'))
        previous = {group['id']: group for group in config['categories']}
        groups = Category.objects.select_related('parent_category').order_by('-index', 'pk')
        changes = {}
        records = []
        new_groups = []
        placements = {}
        pending_pins = []

        for category in groups:
            if not safe_component(category.source_folder):
                raise CommandError(f'分类文件夹名无效：{category.source_folder}')
            parent = category.parent_category
            if parent and (parent.pk == category.pk or parent.parent_category_id):
                raise CommandError(f'分类最多两层：{category.name}')
            group = previous.pop(category.public_id, {}) | {
                'id': category.public_id, 'folder': category.source_folder,
                'label': category.name, 'glyph': category.glyph, 'description': category.description,
            }
            if category.pdf_only:
                group['pdf'] = True
            else:
                group.pop('pdf', None)
            if parent:
                group['parent'] = parent.public_id
            else:
                group.pop('parent', None)
            if category.folder_sections is not None:
                if category.folder_sections:
                    group['folderSections'] = category.folder_sections
                else:
                    group.pop('folderSections', None)
            new_groups.append(group)
        if not new_groups or previous:
            raise CommandError('请先导入仓库内容与已有分类，再导出。')

        groups_by_folder = {group['folder']: group for group in new_groups}
        articles = list(Article.objects.filter(status='p').select_related('category').order_by('pk'))
        for article in articles:
            source_path = article.source_path
            is_about = source_path == ABOUT_PATH
            if article.category_id and article.category.pdf_only:
                raise CommandError(f'PDF 归档分类从文件导入：{article.title}')
            if not source_path:
                basename = slugify(article.title, allow_unicode=True)
                if not safe_component(basename):
                    raise CommandError(f'请为文章添加可用于文件名的标题：{article.title}')
                folder = article.category.source_folder if article.category_id else UNCATEGORIZED_FOLDER
                source_path = f'{folder}/{basename}.md'
            file = root / ABOUT_PATH if is_about else inside(files, source_path)
            if file in changes or (not article.source_path and file.exists()):
                raise CommandError(f'文章文件已存在：{source_path}')
            if not is_about:
                stored_group = groups_by_folder.get(source_path.split('/')[0], {})
                stored_id = stored_group.get('id', 'uncategorized')
                selected_id = article.category.public_id if article.category_id else 'uncategorized'
                default_section = source_section(source_path, stored_group)
                section = article.section if article.section is not None else (
                    default_section if selected_id == stored_id else ''
                )
                if selected_id != stored_id or section != default_section:
                    placements[source_path] = {'category': selected_id, 'section': section}
                if article.pin_on_publish:
                    pending_pins.append(source_path)
            title = '关于我' if is_about else article.title
            current = digest(title, article.body)
            if article.source_path:
                if not file.is_file():
                    raise CommandError(f'原稿已删除：{source_path}')
                disk_title, disk_body = (title, file.read_text(encoding='utf-8-sig')) if is_about else parse_post(file)
                on_disk = digest(disk_title, disk_body)
                if on_disk != article.source_digest and on_disk != current:
                    raise CommandError(f'仓库原稿另有改动，未覆盖：{source_path}')
                if on_disk == current:
                    if article.source_digest != current:
                        records.append((article, source_path, current))
                    continue
            changes[file] = article.body if is_about else f'# {title}\n\n{article.body.lstrip(chr(10))}'
            if not is_about:
                dates[source_path] = article.last_modify_time.isoformat(timespec='seconds')
            records.append((article, source_path, current))

        for source_path in pending_pins:
            PinnedPost.objects.get_or_create(source_path=source_path)
        updated = config | {
            'categories': new_groups,
            'pinnedPosts': list(PinnedPost.objects.values_list('source_path', flat=True)),
            'friendLinks': [
                {'name': item.name, 'url': item.link, **({'avatar': item.avatar} if item.avatar else {}),
                 **({'description': item.description} if item.description else {})}
                for item in Links.objects.filter(is_enable=True)
            ],
        }
        if placements:
            updated['postPlacement'] = placements
        else:
            updated.pop('postPlacement', None)
        if updated != config:
            changes[config_file] = json.dumps(updated, ensure_ascii=False, indent=2) + '\n'
        if dates != json.loads(dates_file.read_text(encoding='utf-8')):
            changes[dates_file] = json.dumps(dates, ensure_ascii=False, indent=2) + '\n'
        for article in articles:
            publish_imported_images(root, article.body)
        for file, text in changes.items():
            write_text(file, text.rstrip('\r\n') + '\n')
        for article, source_path, checksum in records:
            Article.objects.filter(pk=article.pk).update(
                source_path=source_path, source_digest=checksum, pin_on_publish=False,
            )
        self.stdout.write(self.style.SUCCESS(f'已导出 {len(changes)} 份变更文件。请运行 npm run build。'))
