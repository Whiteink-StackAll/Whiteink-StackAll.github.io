import Fuse from './vendor/fuse.mjs';

const normalize = text => text.normalize('NFKC').toLowerCase();

export function makeSearch(records) {
  const entries = records.map(record => ({
    ...record,
    titleKey: normalize(record.title),
    topicKey: normalize([record.category, record.headings].join(' ')),
    bodyKey: normalize(record.body)
  }));
  const fuzzy = new Fuse(entries, {
    keys: [{ name: 'titleKey', weight: 3 }, { name: 'topicKey', weight: 1 }],
    includeScore: true,
    ignoreLocation: true,
    threshold: .34
  });

  return query => {
    const terms = [...new Set(normalize(query).trim().split(/\s+/).filter(Boolean))];
    if (!terms.length) return [];
    const fuzzyMatches = terms.map(term => new Map(
      [...term].length >= 3 ? fuzzy.search(term).map(hit => [hit.refIndex, hit.score]) : []
    ));
    return entries.flatMap((entry, index) => {
      let score = 0;
      let excerpt = '';
      for (const [termIndex, term] of terms.entries()) {
        const position = entry.bodyKey.indexOf(term);
        if (entry.titleKey === term) score += 20;
        else if (entry.titleKey.includes(term)) score += 12;
        else if (entry.topicKey.includes(term)) score += 8;
        else if (position >= 0) score += 4;
        else if (fuzzyMatches[termIndex].has(index)) score += 2 - fuzzyMatches[termIndex].get(index);
        else return [];
        if (position >= 0 && !excerpt && !entry.titleKey.includes(term)) {
          const start = Math.max(0, position - 32);
          const end = Math.min(entry.body.length, position + term.length + 68);
          excerpt = (start ? '…' : '') + entry.body.slice(start, end).trim() + (end < entry.body.length ? '…' : '');
        }
      }
      return [{ entry, score, excerpt: excerpt || entry.summary }];
    }).sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title, 'zh-Hans'));
  };
}
