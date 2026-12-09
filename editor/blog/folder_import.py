import re
import tempfile
import unicodedata
from html import escape, unescape
from pathlib import Path, PurePosixPath
from shutil import copyfile, rmtree
from urllib.parse import quote, unquote, urlsplit
from uuid import uuid4

from django.conf import settings
from django.core.exceptions import ValidationError

from .publishing import inside, safe_component, split_post

MEDIA_PREFIX = '/media/editor/imports/'
BUNDLE_REFERENCE = re.compile(re.escape(MEDIA_PREFIX) + r'([0-9a-f]{32})/')
IMAGE_SUFFIXES = {'.jpg', '.jpeg', '.png', '.gif', '.webp'}
DESTINATION = r'(<[^>\n]+>|(?:\\[()]|[^()\s]|\([^()\n]*\))+)'
MARKDOWN_LINK = re.compile(r'(\]\([ \t]*|^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*)' + DESTINATION)
HTML_IMAGE = re.compile(r"""<img\b(?:[^'"<>]|"[^"]*"|'[^']*')*>""", re.IGNORECASE)
HTML_ATTRIBUTE = re.compile(r"""([^\s=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?""")
INLINE_CODE = re.compile(r'(?<!\x60)(\x60+)(?!\x60).*?(?<!\x60)\1(?!\x60)')
FENCE = re.compile(r'^\s{0,3}(\x60{3,}|~{3,})(.*)$')


def path_key(value):
    return unicodedata.normalize('NFC', value.replace('\\', '/')).casefold()


def valid_image(suffix, header):
    if suffix in {'.jpg', '.jpeg'}:
        return header.startswith(b'\xff\xd8\xff')
    if suffix == '.png':
        return header.startswith(b'\x89PNG\r\n\x1a\n')
    if suffix == '.gif':
        return header.startswith((b'GIF87a', b'GIF89a'))
    return header.startswith(b'RIFF') and header[8:12] == b'WEBP'


def rewrite_image_links(markdown, images, bundle, previous_bundles=()):
    names = {path_key(name): name for name in images}
    missing = set()

    def staged_url(destination):
        try:
            url = urlsplit(destination)
        except ValueError:
            return None
        if url.scheme or url.netloc:
            return None
        path = unquote(url.path)
        previous = BUNDLE_REFERENCE.match(path)
        if previous and previous[1] in previous_bundles:
            path = path[previous.end():]
        elif path.startswith('/'):
            return None
        path = unicodedata.normalize('NFC', PurePosixPath(path).as_posix())
        if not path_key(path).startswith('images/'):
            return None
        name = names.get(path_key(path))
        if not name:
            missing.add(path)
            return None
        suffix = destination[len(url.path):]
        return MEDIA_PREFIX + bundle + '/' + quote(name) + suffix

    def rewrite_html_image(match):
        tag = match[0]
        for attribute in HTML_ATTRIBUTE.finditer(tag, 4):
            if attribute[1].lower() != 'src':
                continue
            for group in (2, 3, 4):
                if attribute[group] is not None:
                    url = staged_url(unescape(attribute[group]))
                    if url:
                        return tag[:attribute.start()] + 'src="' + escape(url, quote=True) + '"' + tag[attribute.end():]
                    break
            break
        return tag

    def rewrite_links(text):
        def replace(match):
            destination = match[2].strip('<>').replace(r'\(', '(').replace(r'\)', ')')
            url = staged_url(destination)
            return match[1] + url if url else match[0]

        parts = []
        start = 0
        for image in HTML_IMAGE.finditer(text):
            parts.extend((MARKDOWN_LINK.sub(replace, text[start:image.start()]), rewrite_html_image(image)))
            start = image.end()
        parts.append(MARKDOWN_LINK.sub(replace, text[start:]))
        return ''.join(parts)

    lines = []
    fence = None
    for line in markdown.splitlines(keepends=True):
        marker = FENCE.match(line)
        if fence:
            if marker and marker[1][0] == fence[0] and len(marker[1]) >= len(fence) and not marker[2].strip():
                fence = None
        elif marker:
            fence = marker[1]
        elif not line.startswith(('    ', '\t')):
            start = 0
            parts = []
            for code in INLINE_CODE.finditer(line):
                parts.extend((rewrite_links(line[start:code.start()]), code[0]))
                start = code.end()
            parts.append(rewrite_links(line[start:]))
            line = ''.join(parts)
        lines.append(line)
    if missing:
        raise ValidationError('新文件夹缺少正文引用的配图：' + '、'.join(sorted(missing)))
    return ''.join(lines)


def read_manuscript(upload, fallback_title, *, is_page=False):
    if upload.size > 5 * 1024 * 1024:
        raise ValidationError('Markdown 文件不能超过 5 MB。')
    try:
        markdown = upload.read().decode('utf-8-sig').replace('\r\n', '\n').replace('\r', '\n')
    except UnicodeDecodeError as exc:
        raise ValidationError('请将 Markdown 保存为 UTF-8 编码。') from exc
    if not markdown.strip():
        raise ValidationError('Markdown 正文为空。')
    title, body = (fallback_title, markdown) if is_page else split_post(markdown, fallback_title)
    if not body.strip():
        raise ValidationError('Markdown 只有标题，没有正文。')
    return {'title': title, 'body': body, 'image_count': 0}


def stage_folder(paths, uploads, *, is_page=False, previous_body='', manuscript_path=''):
    if not paths or len(paths) != len(uploads):
        raise ValidationError('请选择文章文件夹。')
    entries = {}
    root = paths[0].replace('\\', '/').split('/')[0]
    for name, upload in zip(paths, uploads, strict=True):
        name = name.replace('\\', '/')
        parts = name.split('/')
        if len(parts) < 2 or parts[0] != root or len(name) > 500 or not all(map(safe_component, parts)):
            raise ValidationError('请上传一个文件夹，文件名须为有效的相对路径。')
        key = '/'.join(parts[1:])
        normalized_key = path_key(key)
        if normalized_key in entries:
            raise ValidationError(f'文件名重复：{key}')
        entries[normalized_key] = (key, upload)

    manuscript = None
    if manuscript_path:
        selected = manuscript_path.replace('\\', '/')
        selected_key = path_key(selected)
        if selected_key.startswith(path_key(root) + '/'):
            selected_key = path_key(selected.split('/', 1)[1])
        manuscript = entries.get(selected_key)
        if not manuscript:
            raise ValidationError('选择的 Markdown 文件不在上传文件夹中。')
    manuscript = manuscript or entries.get(path_key(f'{root}.md'))
    if not manuscript:
        candidates = [
            entry for key, entry in entries.items()
            if '/' not in key and key.endswith('.md')
        ]
        if not candidates:
            raise ValidationError('文件夹根目录找不到 Markdown 文件。')
        if len(candidates) > 1:
            raise ValidationError(f'根目录有多份 Markdown 文件，请只保留一份，或将要导入的文件命名为 {root}.md。')
        manuscript = candidates[0]
    name, upload = manuscript
    manuscript = read_manuscript(upload, PurePosixPath(name).stem, is_page=is_page)

    images = {}
    for key, upload in entries.values():
        suffix = PurePosixPath(key).suffix.lower()
        if key.casefold().startswith('images/') and suffix in IMAGE_SUFFIXES:
            if not valid_image(suffix, upload.read(12)):
                raise ValidationError(f'图片内容与文件格式不符：{key}')
            upload.seek(0)
            images[key] = upload
    if sum(upload.size for upload in images.values()) > 100 * 1024 * 1024:
        raise ValidationError('图片总大小不能超过 100 MB。')
    bundle = uuid4().hex
    body = rewrite_image_links(manuscript['body'], images, bundle, set(BUNDLE_REFERENCE.findall(previous_body)))
    if body == manuscript['body']:
        return manuscript

    private = settings.STATE / 'imports'
    private.mkdir(parents=True, exist_ok=True)
    temporary = Path(tempfile.mkdtemp(dir=private))
    try:
        for name, upload in images.items():
            destination = inside(temporary, name)
            destination.parent.mkdir(parents=True, exist_ok=True)
            with destination.open('wb') as stream:
                for chunk in upload.chunks():
                    stream.write(chunk)
        temporary.rename(private / bundle)
    finally:
        rmtree(temporary, ignore_errors=True)
    return manuscript | {
        'body': body,
        'image_count': len(images),
    }


def publish_imported_images(site, markdown):
    private = settings.STATE / 'imports'
    public = site / MEDIA_PREFIX.strip('/')
    for bundle in set(BUNDLE_REFERENCE.findall(markdown)):
        source = inside(private, bundle)
        if not source.is_dir():
            continue  # Already published bundles may have been imported from Git on another computer.
        for image in source.rglob('*'):
            if image.is_file():
                target = inside(public, image.relative_to(private))
                if not target.exists():
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as stream:
                        temporary = Path(stream.name)
                    try:
                        copyfile(image, temporary)
                        temporary.replace(target)
                    finally:
                        temporary.unlink(missing_ok=True)
