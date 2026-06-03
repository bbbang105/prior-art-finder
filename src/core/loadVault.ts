import fg from 'fast-glob';
import matter from 'gray-matter';
import fs from 'node:fs';
import path from 'node:path';
import type { Doc } from './types.js';

const EXCLUDE: RegExp[] = [
  /(^|\/)Daily\//,
  /(^|\/)\d{2}\.\d{2}\.\d{2}\.md$/,   // 26.01.12.md style, at any depth incl. root
  /_index\.md$/, /_schema\.md$/, /_log\.md$/,
  /^98\.Assets\//,
  /(^|\/)Templates\//,                // the Templates folder only
  /my-claude-feedback/,
];

export function loadVault(vaultPath: string): Doc[] {
  const files = fg.sync('**/*.md', { cwd: vaultPath, absolute: true });
  const docs: Doc[] = [];
  for (const abs of files) {
    const rel = path.relative(vaultPath, abs).split(path.sep).join('/');
    if (EXCLUDE.some(re => re.test(rel))) continue;
    let raw: string;
    try { raw = fs.readFileSync(abs, 'utf8'); } catch { continue; }
    let data: Record<string, unknown> = {};
    let body = raw;
    try { const p = matter(raw); data = p.data; body = p.content; } catch { /* keep raw body */ }
    const h1 = body.match(/^#\s+(.+)$/m)?.[1];
    const title = (typeof data.title === 'string' && data.title) || h1 || path.basename(abs, '.md');
    docs.push({
      path: rel,
      title,
      domain: typeof data.domain === 'string' ? data.domain : null,
      kind: typeof data.kind === 'string' ? data.kind : null,
      body,
    });
  }
  return docs;
}
