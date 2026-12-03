"""Render the pages prepared by the Markdown/PDF publishing pipeline."""
import json
import sys
from hashlib import sha256
from pathlib import Path

from django.conf import settings
from django.template import Context, Engine

ROOT = Path(__file__).resolve().parent.parent
settings.configure(USE_I18N=False, USE_TZ=False)
engine = Engine(dirs=[str(ROOT / 'site/templates')])
css_versions = {
    name: sha256((ROOT / 'ink' / f'{name}.css').read_bytes()).hexdigest()[:12]
    for name in ('style', 'theme')
}

for page in json.load(sys.stdin):
    route = page['path'].lstrip('/')
    dest = (ROOT / (route + 'index.html' if not route or route.endswith('/') else route)).resolve()
    if not dest.is_relative_to(ROOT) or dest.suffix != '.html':
        raise ValueError(f'无效的页面地址：{page["path"]}')
    dest.parent.mkdir(parents=True, exist_ok=True)
    context = Context(page['context'] | {'css_versions': css_versions})
    output = engine.get_template(page['template']).render(context).strip() + '\n'
    dest.write_text(output, encoding='utf-8', newline='\n')
