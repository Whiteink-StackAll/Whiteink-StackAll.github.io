"""Concatenate all pages of related source PDFs in the configured order."""
import json
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile

from pypdf import PdfReader, PdfWriter

source = Path(sys.argv[1])
repo = Path(__file__).resolve().parent.parent
merges = json.loads((repo / 'site/pdf-merges.json').read_text(encoding='utf-8'))

for merge in merges:
    writer = PdfWriter()
    expected = 0
    for name in merge['inputs']:
        reader = PdfReader(source / name)
        count = len(reader.pages)
        writer.append(reader, outline_item=Path(name).stem.removesuffix(' - White_ink - 博客园'))
        expected += count

    output = repo / 'media' / merge['output']
    output.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=output.parent, suffix='.pdf', delete=False) as stream:
        temporary = Path(stream.name)
        try:
            writer.write(stream)
        except Exception:
            stream.close()
            temporary.unlink(missing_ok=True)
            raise
    try:
        if len(PdfReader(temporary).pages) != expected:
            raise ValueError(f'合并后的 PDF 页数不正确：{output}')
        if not output.exists() or output.read_bytes() != temporary.read_bytes():
            temporary.replace(output)
    finally:
        temporary.unlink(missing_ok=True)
    print(f'{merge["output"]} · {expected} 页')
