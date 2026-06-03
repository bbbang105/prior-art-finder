import MiniSearch from 'minisearch';
import type { Doc, Hit, Filters } from './types.js';

export function buildIndex(docs: Doc[]): MiniSearch {
  const ms = new MiniSearch({
    idField: 'path',
    fields: ['title', 'body'],
    storeFields: ['title', 'domain', 'kind', 'path', 'body'],
    searchOptions: { boost: { title: 3 }, prefix: true, fuzzy: 0.2 },
  });
  ms.addAll(docs);
  return ms;
}

function makeSnippet(body: string, terms: string[]): string {
  const lines = body.split('\n').map(l => l.trim()).filter(Boolean);
  const lc = terms.map(t => t.toLowerCase());
  const idx = lines.findIndex(l => {
    const low = l.toLowerCase();
    return lc.some(t => low.includes(t));
  });
  const line = idx >= 0 ? lines[idx] : (lines[0] ?? '');
  return line.slice(0, 200);
}

export function search(ms: MiniSearch, query: string, filters: Filters = {}): Hit[] {
  const limit = Number.isFinite(filters.limit) && (filters.limit as number) > 0 ? (filters.limit as number) : 8;
  const results = ms.search(query).filter(r => {
    if (filters.excludeDomain && r.domain === filters.excludeDomain) return false;
    if (filters.includeDomain && r.domain !== filters.includeDomain) return false;
    if (filters.includeKind && r.kind !== filters.includeKind) return false;
    return true;
  });
  return results.slice(0, limit).map(r => ({
    path: r.path as string,
    title: r.title as string,
    domain: (r.domain as string) ?? null,
    kind: (r.kind as string) ?? null,
    score: Math.round(r.score * 10) / 10,
    snippet: makeSnippet(r.body as string, r.terms),
  }));
}
