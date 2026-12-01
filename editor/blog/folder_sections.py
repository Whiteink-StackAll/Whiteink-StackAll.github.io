import json

from django.conf import settings


def folder_groups():
    config = json.loads((settings.SITE / 'site/settings.json').read_text(encoding='utf-8'))
    return {group['id']: group for group in config['categories'] if group.get('sectionsFromFolders')}


def folder_sections(category, group):
    paths = set()
    sources = [('media', '.pdf')]
    if not category.pdf_only:
        sources.append(('site/content', '.md'))
    for base, suffix in sources:
        directory = settings.SITE / base / group['folder']
        for file in directory.rglob('*'):
            if file.suffix.lower() != suffix or not file.is_file():
                continue
            parts = file.parent.relative_to(directory).parts
            for depth in range(1, len(parts) + 1):
                paths.add('/'.join(parts[:depth]))
    metadata = category.folder_sections
    if metadata is None:
        metadata = group.get('folderSections', {})
    return {
        path: {
            'label': metadata.get(path, {}).get('label', path.rsplit('/', 1)[-1]),
            'description': metadata.get(path, {}).get('description', ''),
            'index': metadata.get(path, {}).get('index', 0),
        }
        for path in sorted(paths | metadata.keys())
    }


def section_label(path, sections):
    parts = path.split('/')
    return ' / '.join(
        sections.get('/'.join(parts[:depth]), {}).get('label', name)
        for depth, name in enumerate(parts, start=1)
    )
