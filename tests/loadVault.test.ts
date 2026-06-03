import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadVault } from '../src/core/loadVault.js';

const VAULT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/vault');

describe('loadVault', () => {
  const docs = loadVault(VAULT);
  const paths = docs.map(d => d.path);

  it('includes real notes', () => {
    expect(paths).toContain('00.Inbox/ProjectA/PR/PR-66 fcm push.md');
    expect(paths).toContain('01.Projects/ProjectB/notes/og-image.md');
  });

  it('excludes Daily, _index', () => {
    expect(paths.some(p => p.includes('/Daily/'))).toBe(false);
    expect(paths.some(p => p.endsWith('_index.md'))).toBe(false);
  });

  it('excludes a root-level Daily folder', () => {
    expect(paths.some(p => p.startsWith('Daily/'))).toBe(false);
  });

  it('parses frontmatter and title', () => {
    const pr66 = docs.find(d => d.path.endsWith('PR-66 fcm push.md'))!;
    expect(pr66.domain).toBe('ProjectA');
    expect(pr66.kind).toBe('pr');
    expect(pr66.title).toContain('PR-66');
    expect(pr66.body).toContain('FCM');
  });
});
