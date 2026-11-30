import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);
const pdfAssets = path.dirname(require.resolve('pdfjs-dist/package.json')).replaceAll('\\', '/') + '/';

export async function searchablePdf(file) {
  const job = getDocument({
    data: new Uint8Array(fs.readFileSync(file)),
    cMapUrl: pdfAssets + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: pdfAssets + 'standard_fonts/',
    useSystemFonts: true,
    verbosity: VerbosityLevel.ERRORS
  });
  try {
    const pdf = await job.promise;
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const text = await page.getTextContent();
      pages.push(text.items.map(item => 'str' in item ? item.str + (item.hasEOL ? ' ' : '') : '').join(''));
      page.cleanup();
    }
    return pages.join(' ');
  } finally {
    await job.destroy();
  }
}
