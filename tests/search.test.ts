import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadVault } from '../src/core/loadVault.js';
import { buildIndex, search } from '../src/core/search.js';

const VAULT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/vault');
const idx = buildIndex(loadVault(VAULT));

describe('search', () => {
  it('ranks the FCM push PR first for "fcm push firebase"', () => {
    const hits = search(idx, 'fcm push firebase');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].path).toContain('PR-66');
  });

  it('excludeDomain removes MyApp notes', () => {
    const hits = search(idx, 'push', { excludeDomain: 'MyApp' });
    expect(hits.every(h => h.domain !== 'MyApp')).toBe(true);
  });

  it('includeKind filters by kind', () => {
    const hits = search(idx, 'firebase', { includeKind: 'pr' });
    expect(hits.every(h => h.kind === 'pr')).toBe(true);
  });

  it('returns a non-empty snippet', () => {
    const hits = search(idx, 'fcm push');
    expect(hits[0].snippet.length).toBeGreaterThan(0);
  });
});
