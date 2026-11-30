"""Render the pages prepared by the Markdown/PDF publishing pipeline."""
import json
import sys
from pathlib import Path

from django.conf import settings
from django.template import Context, Engine

ROOT = Path(__file__).resolve().parent.parent
settings.configure(USE_I18N=False, USE_TZ=False)
engine = Engine(dirs=[str(ROOT / 'site/templates')])

for page in json.load(sys.stdin):
    route = page['path'].lstrip('/')
    dest = (ROOT / (route + 'index.html' if not route or route.endswith('/') else route)).resolve()
    if not dest.is_relative_to(ROOT) or dest.suffix != '.html':
        raise ValueError(f'无效的页面地址：{page["path"]}')
    dest.parent.mkdir(parents=True, exist_ok=True)
    output = engine.get_template(page['template']).render(Context(page['context'])).strip() + '\n'
    dest.write_text(output, encoding='utf-8', newline='\n')
