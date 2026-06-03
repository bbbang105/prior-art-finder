# CLAUDE.md

이 파일은 Claude Code가 이 프로젝트에서 작업할 때 참조하는 가이드입니다.

---

## 프로젝트 개요

**Prior-Art Finder** — 내 Obsidian vault(과거 PR·트러블슈팅·설계 노트)를 키워드(BM25)로 검색하고, 상위 노트를 LLM이 "이렇게 했었음 → 함정 → 출처"로 합성해 돌려주는 도구.

핵심 설계: **순수 검색 코어(LLM 없음) + 얇은 어댑터(CLI·Web)**. 코어는 결정적이라 단위테스트로 검증하고, 합성(LLM 호출)은 항상 엣지(웹의 `/api/chat`)에서만 한다.

### 기술 스택

| 구분 | 기술 |
|------|------|
| Framework | Next.js 16 (App Router), React 19 |
| Language | TypeScript (ESM, `"type":"module"`) |
| Search | MiniSearch (인메모리 BM25) |
| Parsing | gray-matter (frontmatter), fast-glob |
| Chat | Vercel AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/anthropic`) |
| Model | Claude Haiku (`claude-haiku-4-5-20251001`) |
| Styling | Tailwind CSS v4 (흑백 미니멀) |
| Test | Vitest |
| Runner | tsx (CLI 직접 실행, 빌드 불필요) |

---

## 빌드 및 실행

```bash
npm install
cp .env.example .env.local   # ANTHROPIC_API_KEY, VAULT_PATH
npm run dev                  # 웹 (http://localhost:3000)
npm run build                # 프로덕션 빌드
npm test                     # 코어 단위테스트 (vitest)
npm run search "<query>" -- --limit=5   # CLI
```

---

## 디렉토리

```
src/core/    # 검색 엔진 (수정 시 반드시 테스트). types · loadVault · search
src/cli/     # prior-art.ts — JSON 출력 CLI
src/app/     # Next.js: page.tsx(챗 UI) · api/chat/route.ts(검색+합성)
tests/       # vitest + fixtures/vault (미니 vault)
docs/        # specs · plans · mockup
```

## 작업 규칙

- **코어 변경 = TDD.** `tests/`의 실패 테스트 먼저 → 구현 → 통과 → 커밋. `npm test` 항상 초록 유지.
- **합성(LLM)은 코어에 넣지 않는다.** 코어는 순수 검색만. 합성은 `src/app/api/chat`에서.
- **시크릿 금지.** `ANTHROPIC_API_KEY`는 서버 전용(`.env.local`, gitignore). 클라이언트로 노출 금지.
- **vault 내용 커밋 금지.** vault는 런타임에 `VAULT_PATH`로만 읽는다.
- 커밋: Conventional Commits (`feat`/`fix`/`docs`/`test`/`chore`/`refactor`/`perf`/`ci`). 변경 파일만 명시적 add.
- 기본 브랜치: `dev`.

## 환경 변수

| 변수 | 용도 |
|------|------|
| `VAULT_PATH` | Obsidian vault 절대경로 (요청 시 읽음) |
| `ANTHROPIC_API_KEY` | 웹 챗 합성 (서버 전용) |
