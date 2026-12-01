import hashlib
import re
from pathlib import Path

ABOUT_PATH = 'site/about.md'
UNCATEGORIZED_FOLDER = '_uncategorized'
TITLE = re.compile(r'^#\s+(.+?)\s*\n')
PORTABLE_COMPONENT = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
WINDOWS_DEVICE = re.compile(r'(?i)^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)')


def parse_post(file):
    return split_post(file.read_text(encoding='utf-8-sig'), file.stem)


def split_post(text, fallback_title):
    title = TITLE.match(text)
    return (title.group(1).strip(), text[title.end():]) if title else (fallback_title, text)


def source_section(source, category):
    if not source or not category.get('sectionsFromFolders'):
        return ''
    folder, _, relative = source.partition('/')
    return relative.rpartition('/')[0] if folder == category['folder'] else ''


def digest(title, body):
    return hashlib.sha256((title + '\0' + body.replace('\r\n', '\n').strip('\n')).encode()).hexdigest()


def safe_component(value):
    return bool(value and value not in ('.', '..') and not value.endswith((' ', '.'))
                and not PORTABLE_COMPONENT.search(value) and not WINDOWS_DEVICE.match(value))


def inside(root, name):
    file = (root / name).resolve()
    if not file.is_relative_to(root.resolve()):
        raise ValueError(f'路径超出了发布目录：{name}')
    return file


def write_text(file, text):
    file.parent.mkdir(parents=True, exist_ok=True)
    temporary = file.with_name(file.name + '.publishing')
    temporary.write_text(text, encoding='utf-8', newline='\n')
    temporary.replace(file)
