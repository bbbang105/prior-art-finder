# Prior-Art Finder — Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a keyword search engine over the Obsidian vault that, given a dev problem, returns ranked prior-art notes (PRs/docs/troubleshooting) with citations — usable from Claude Code via a `/prior-art` skill.

**Architecture:** Pure TS core (`loadVault` → `search` via MiniSearch BM25) reading vault `.md` directly. A thin Node CLI exposes JSON results. A Claude Code skill drives the CLI (with query expansion) and synthesizes the answer. No embeddings, no external API, no DB. Web shell is Phase 2 (out of scope).

**Tech Stack:** TypeScript, Node ≥20, vitest, fast-glob, gray-matter, minisearch, tsx.

**Spec:** `docs/specs/2026-06-03-prior-art-finder-design.md`

---

## File Structure

```
~/Desktop/prior-art-finder/
├── package.json            # deps, scripts
├── tsconfig.json
├── vitest.config.ts
├── src/core/types.ts       # Doc, Hit, Filters
├── src/core/loadVault.ts   # vault .md → Doc[] (parse + exclusion rules)
├── src/core/search.ts      # buildIndex + search (MiniSearch BM25 + filters + snippet)
├── src/cli/prior-art.ts    # arg parse → JSON Hit[] to stdout
├── tests/fixtures/vault/    # mini vault for deterministic tests
├── tests/loadVault.test.ts
└── tests/search.test.ts
```

Claude Code skill (outside project): `~/.claude/skills/prior-art/SKILL.md`

---

## Task 0: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`

- [ ] **Step 1: Init project and git**

```bash
cd ~/Desktop/prior-art-finder
git init
npm init -y
npm pkg set type="module"
npm install minisearch gray-matter fast-glob
npm install -D typescript tsx vitest @types/node
```

- [ ] **Step 2: Write `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Write `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tests/**/*.test.ts'] } });
```

- [ ] **Step 4: Add scripts to `package.json`**

```bash
npm pkg set scripts.test="vitest run"
npm pkg set scripts.search="tsx src/cli/prior-art.ts"
```

- [ ] **Step 5: Commit**

```bash
printf "node_modules\ndist\n" > .gitignore
git add .gitignore package.json package-lock.json tsconfig.json vitest.config.ts
git commit -m "chore: scaffold prior-art-finder (ts, vitest, deps)"
```

---

## Task 1: Core types

**Files:**
- Create: `src/core/types.ts`

- [ ] **Step 1: Write `src/core/types.ts`**

```ts
export interface Doc {
  path: string;          // vault-relative path, e.g. "00.Inbox/ProjectA/PR/PR-66 ....md"
  title: string;
  domain: string | null;
  kind: string | null;   // pr | plan | spec | doc | note | moc
  body: string;
}

export interface Hit {
  path: string;
  title: string;
  domain: string | null;
  kind: string | null;
  score: number;
  snippet: string;
}

export interface Filters {
  excludeDomain?: string;
  includeDomain?: string;
  includeKind?: string;
  limit?: number;        // default 8
}
```

- [ ] **Step 2: Commit**

```bash
git add src/core/types.ts
git commit -m "feat(core): add Doc/Hit/Filters types"
```

---

## Task 2: loadVault

**Files:**
- Create: `tests/fixtures/vault/` (several `.md`), `tests/loadVault.test.ts`, `src/core/loadVault.ts`

- [ ] **Step 1: Create fixture mini-vault**

Create these files with exactly this content:

`tests/fixtures/vault/00.Inbox/ProjectA/PR/PR-66 fcm push.md`
```md
---
domain: ProjectA
kind: pr
---
# PR-66 새 글 등록 시 FCM 푸시 알림
서버 Firebase Admin SDK 로 FCM 푸시 발송. after() 로 응답 후 처리.
```

`tests/fixtures/vault/00.Inbox/ProjectA/PR/PR-51 firebase sw key.md`
```md
---
domain: ProjectA
kind: pr
---
# PR-51 SW 설정 환경변수 런타임 주입
service worker 에 설정값을 빌드타임에서 런타임 주입 방식으로 전환.
```

`tests/fixtures/vault/01.Projects/ProjectB/notes/og-image.md`
```md
---
domain: ProjectB
kind: doc
---
# OG 이미지 동적 생성
동적 OG 썸네일 생성 메모.
```

`tests/fixtures/vault/Start-Up/MyApp/index.md`
```md
---
domain: MyApp
kind: note
---
# MyApp push 계획
MyApp 에서 푸시 알림 붙일 예정.
```

`tests/fixtures/vault/00.Inbox/Daily/26-01-12.md`
```md
# 데일리 노트 (제외 대상)
fcm push 라는 단어가 있어도 제외돼야 함.
```

`tests/fixtures/vault/00.Inbox/ProjectA/_index.md`
```md
---
type: moc
---
# ProjectA index (제외 대상)
```

- [ ] **Step 2: Write the failing test**

`tests/loadVault.test.ts`
```ts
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

  it('parses frontmatter and title', () => {
    const pr66 = docs.find(d => d.path.endsWith('PR-66 fcm push.md'))!;
    expect(pr66.domain).toBe('ProjectA');
    expect(pr66.kind).toBe('pr');
    expect(pr66.title).toContain('PR-66');
    expect(pr66.body).toContain('FCM');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — cannot find module `../src/core/loadVault.js`.

- [ ] **Step 4: Write `src/core/loadVault.ts`**

```ts
import fg from 'fast-glob';
import matter from 'gray-matter';
import fs from 'node:fs';
import path from 'node:path';
import type { Doc } from './types.js';

const EXCLUDE: RegExp[] = [
  /\/Daily\//,
  /\/\d{2}\.\d{2}\.\d{2}\.md$/,   // 26.01.12.md style
  /_index\.md$/, /_schema\.md$/, /_log\.md$/,
  /^98\.Assets\//, /Templates/,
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
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add tests/fixtures/vault tests/loadVault.test.ts src/core/loadVault.ts
git commit -m "feat(core): loadVault parses md + applies exclusion rules"
```

---

## Task 3: search (MiniSearch BM25 + filters + snippet)

**Files:**
- Create: `tests/search.test.ts`, `src/core/search.ts`

- [ ] **Step 1: Write the failing test**

`tests/search.test.ts`
```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — cannot find module `../src/core/search.js`.

- [ ] **Step 3: Write `src/core/search.ts`**

```ts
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
  const limit = filters.limit ?? 8;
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS (all loadVault + search tests).

- [ ] **Step 5: Commit**

```bash
git add tests/search.test.ts src/core/search.ts
git commit -m "feat(core): BM25 search with domain/kind filters and snippet"
```

---

## Task 4: CLI

**Files:**
- Create: `src/cli/prior-art.ts`

- [ ] **Step 1: Write `src/cli/prior-art.ts`**

```ts
import os from 'node:os';
import path from 'node:path';
import { loadVault } from '../core/loadVault.js';
import { buildIndex, search } from '../core/search.js';
import type { Filters } from '../core/types.js';

function parseArgs(argv: string[]): { query: string; filters: Filters } {
  const positional: string[] = [];
  const filters: Filters = {};
  for (const a of argv) {
    if (a.startsWith('--exclude-domain=')) filters.excludeDomain = a.split('=')[1];
    else if (a.startsWith('--include-domain=')) filters.includeDomain = a.split('=')[1];
    else if (a.startsWith('--include-kind=')) filters.includeKind = a.split('=')[1];
    else if (a.startsWith('--limit=')) filters.limit = Number(a.split('=')[1]);
    else positional.push(a);
  }
  return { query: positional.join(' '), filters };
}

function main() {
  const { query, filters } = parseArgs(process.argv.slice(2));
  if (!query.trim()) {
    console.error('usage: prior-art "<query>" [--exclude-domain=X] [--include-kind=pr] [--limit=N]');
    process.exit(1);
  }
  const vaultPath = process.env.VAULT_PATH || path.join(os.homedir(), 'Documents', 'Obsidian Vault');
  const docs = loadVault(vaultPath);
  const idx = buildIndex(docs);
  const hits = search(idx, query, filters);
  process.stdout.write(JSON.stringify({ query, vaultPath, loaded: docs.length, hits }, null, 2) + '\n');
}

main();
```

- [ ] **Step 2: Smoke test against fixtures**

Run:
```bash
VAULT_PATH=tests/fixtures/vault npx tsx src/cli/prior-art.ts "fcm push" --exclude-domain=MyApp
```
Expected: JSON with `hits[0].path` containing `PR-66`, and no MyApp entries.

- [ ] **Step 3: Commit**

```bash
git add src/cli/prior-art.ts
git commit -m "feat(cli): prior-art CLI emits ranked JSON hits"
```

---

## Task 5: Claude Code skill

**Files:**
- Create: `~/.claude/skills/prior-art/SKILL.md`

- [ ] **Step 1: Write the skill**

```markdown
---
name: prior-art
description: 내가 과거 프로젝트(ProjectA·ProjectC·ProjectB 등)에서 이미 푼 해법을 Obsidian vault에서 검색해, 현재(주로 MyApp) 개발 문제에 출처와 함께 답한다. 수동 호출 전용. 사용법 `/prior-art <문제/질문>`.
---

# prior-art

현재 개발 문제에 대해 vault에 쌓인 과거 해법(PR·트러블슈팅·plan/spec)을 찾아 "이렇게 했음 + 함정 + 출처"로 답한다.

도구 경로: `~/Desktop/prior-art-finder` (검색 코어/CLI)
vault: `~/Documents/Obsidian Vault` (env `VAULT_PATH` 기본값)

## 동작

1. **쿼리 확장**: 사용자 문제를 키워드로 펼친다 (동의어 포함). 예: "FCM 푸시" → `FCM 푸시 알림 push firebase notification`.
2. **검색 실행** (Bash):
   ```bash
   cd ~/Desktop/prior-art-finder && npx tsx src/cli/prior-art.ts "<확장 키워드>" --exclude-domain=MyApp --limit=8
   ```
   기본 `--exclude-domain=MyApp` (과거 프로젝트만). 특정 도메인만 보려면 `--include-domain=ProjectA`, 종류는 `--include-kind=pr`.
3. **본문 확인**: 상위 결과 노트 본문을 Obsidian CLI로 읽는다:
   ```bash
   /Applications/Obsidian.app/Contents/MacOS/Obsidian read path="<hit.path>"
   ```
   (Obsidian 앱 실행 필요. 미실행이면 snippet만으로 합성하고 안내.)
4. **합성**: 한국어로 "이렇게 했었음 → 함정(전에 당한 것) → 출처 `[[노트]]`" 구조로 답한다. 추측은 표시.

## 원칙
- 출처 없는 단정 금지 — 항상 `[[노트경로]]` 인용.
- 결과 0이면 키워드를 넓혀 1회 재검색 후, 없으면 솔직히 "과거 기록 없음".
- vault는 읽기만. 수정 금지.
```

- [ ] **Step 2: Manual verification**

In a new Claude Code session, run `/prior-art "FCM 푸시 붙이려는데 전에 어떻게 했지"`.
Expected: skill runs the CLI, finds ProjectA PR-66/51/52-style notes, synthesizes how-to + 함정 + 출처.

- [ ] **Step 3: Commit (project README note)**

```bash
cd ~/Desktop/prior-art-finder
printf '# Prior-Art Finder\n\nKeyword search over my Obsidian vault for past solutions.\nUsed from Claude Code via the `prior-art` skill. See docs/specs and docs/plans.\n' > README.md
git add README.md
git commit -m "docs: README + prior-art Claude Code skill (skill lives in ~/.claude/skills)"
```

---

## Self-Review

- **Spec coverage:** core(loadVault/search/types) ✓ Task1-3 · CLI ✓ Task4 · CC skill ✓ Task5 · 합성=엣지(skill) ✓ · 제외규칙 ✓ Task2 · domain/kind 필터 ✓ Task3 · 성공기준(FCM→ProjectA PR) ✓ Task3 test + Task5 verify. Web=Phase 2 (의도적 제외).
- **Placeholders:** none — every step has full code/commands.
- **Type consistency:** `Doc/Hit/Filters` (Task1) used identically in loadVault(Task2), search(Task3), cli(Task4). `buildIndex`/`search` signatures match between Task3 def and Task4 use. `loadVault(vaultPath)` consistent.

---

## Execution Handoff
(아래 선택지는 플랜 저장 후 사용자에게 제시한다.)
