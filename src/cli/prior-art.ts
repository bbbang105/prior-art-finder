import os from 'node:os';
import path from 'node:path';
import { loadVault } from '../core/loadVault.js';
import { buildIndex, search } from '../core/search.js';
import type { Filters } from '../core/types.js';

export function parseArgs(argv: string[]): { query: string; filters: Filters } {
  const positional: string[] = [];
  const filters: Filters = {};
  for (const a of argv) {
    const val = a.slice(a.indexOf('=') + 1);
    if (a.startsWith('--exclude-domain=')) filters.excludeDomain = val;
    else if (a.startsWith('--include-domain=')) filters.includeDomain = val;
    else if (a.startsWith('--include-kind=')) filters.includeKind = val;
    else if (a.startsWith('--limit=')) {
      const n = Number(val);
      if (Number.isFinite(n) && n > 0) filters.limit = n;
    } else positional.push(a);
  }
  return { query: positional.join(' '), filters };
}

function main() {
  const { query, filters } = parseArgs(process.argv.slice(2));
  if (!query.trim()) {
    console.error('usage: prior-art "<query>" [--exclude-domain=X] [--include-domain=X] [--include-kind=pr] [--limit=N]');
    process.exit(1);
  }
  const vaultPath = process.env.VAULT_PATH || path.join(os.homedir(), 'Documents', 'Obsidian Vault');
  const docs = loadVault(vaultPath);
  const idx = buildIndex(docs);
  const hits = search(idx, query, filters);
  process.stdout.write(JSON.stringify({ query, vaultPath, loaded: docs.length, hits }, null, 2) + '\n');
}

if (process.argv[1] && /[\\/]prior-art(\.js|\.ts)?$/.test(process.argv[1])) main();
