<h1 align="center">Hippo</h1>

<p align="center">
  <b>Find what you've already solved.</b><br/>
  Chat with your own Obsidian notes (PRs, troubleshooting, design docs) to recall how you solved a problem before — with sources.
</p>

<p align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-000000?style=flat&logo=nextdotjs&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-20232a?style=flat&logo=react&logoColor=61DAFB" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind-0a0a0a?style=flat&logo=tailwindcss&logoColor=38BDF8" />
  <img alt="Vercel AI SDK" src="https://img.shields.io/badge/Vercel%20AI%20SDK-000000?style=flat&logo=vercel&logoColor=white" />
  <img alt="Claude" src="https://img.shields.io/badge/Claude%20Haiku-191919?style=flat&logo=anthropic&logoColor=white" />
  <img alt="AWS Bedrock" src="https://img.shields.io/badge/AWS%20Bedrock-232F3E?style=flat&logo=amazonaws&logoColor=white" />
  <img alt="MiniSearch" src="https://img.shields.io/badge/MiniSearch%20BM25-444?style=flat" />
  <img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-2e7d32?style=flat" />
</p>

---

## Why

A solo developer keeps re-solving problems they've **already solved** in past projects (push notifications, OAuth, CI/CD, OG images …). The answers live in your Obsidian vault as PR summaries and troubleshooting notes — but you can't get them out unless you remember the exact path.

Hippo **searches that vault with keyword ranking (BM25)** and has an **LLM synthesize the top notes into "here's how I did it → gotchas → sources."**

## Architecture

```
core (search engine)  ──┬──►  CLI            (terminal / Claude Code skill)
  loadVault · search    └──►  Web (Next.js)  (chat UI + LLM synthesis)
```

- **core** — reads vault `.md`, parses frontmatter (`domain` / `kind`) + body into a MiniSearch index. Pure, deterministic, LLM-free.
- **CLI** — `tsx src/cli/hippo.ts "<query>"` → ranked JSON.
- **Web** — a black-and-white, ChatGPT/Vercel-style chat. The server retrieves notes and streams a cited (`[[path]]`) answer.

## Quickstart

```bash
pnpm install
cp .env.example .env.local      # set VAULT_PATH + a provider (below)
pnpm dev                     # http://localhost:3000  (chat web)

# or straight from the terminal:
pnpm run find "how did I implement push notifications" --limit=5
pnpm test                        # core unit tests
```

### Provider — Anthropic API **or** AWS Bedrock

The chat synthesis runs on **Claude Haiku** through either provider:

```bash
# Option A — Anthropic API
ANTHROPIC_API_KEY=sk-ant-...

# Option B — AWS Bedrock (uses the AWS credential chain)
USE_BEDROCK=1
AWS_REGION=us-east-1
AWS_PROFILE=your-bedrock-profile
BEDROCK_MODEL_ID=us.anthropic.claude-haiku-4-5-20251001-v1:0
```

Keys/credentials are read **server-side only** and are never committed.

## How it works

1. Your message hits `/api/chat`.
2. `loadVault → buildIndex → search` retrieves the top‑K relevant notes (with `domain` / `kind` filters).
3. Those notes become context for **Claude Haiku**, which streams back a cited answer.

> The vault is read **locally only**. No notes are ever committed to this repo.

## Project structure

```
src/
  core/        # types · loadVault · search   (search engine)
  cli/         # hippo.ts                 (JSON CLI)
  app/         # Next.js App Router (chat UI + /api/chat)
tests/         # vitest (fixture mini-vault)
docs/          # design, implementation plan, mockup
```

## Excluded from search

Daily notes · images/attachments · `_index` / `_schema` / `_log` · `Templates` · cache folders.

## Local stack (semantic search)

의미검색을 켜려면 로컬 pgvector + Ollama 임베딩 모델이 필요해요. 관리 스크립트로 한 번에:

```bash
./scripts/hippo up        # pgvector 컨테이너 + Ollama 확인 + 웹(localhost:3000)
./scripts/hippo down      # 웹 + pg 정지 (down --all 이면 ollama 까지)
./scripts/hippo status    # pg / ollama / web / 임베딩된 노트 수
./scripts/hippo logs pg     # pgvector 로그
./scripts/hippo logs ollama # 임베딩 모델 로그
./scripts/hippo embed     # vault를 (재)임베딩
```

- pg: Docker 컨테이너 `hippo-pg`(named volume `hippo-pgdata`, `--restart unless-stopped`).
- ollama: 로컬 설치(`brew install ollama`) + `ollama pull bge-m3`.
- 키워드(BM25)는 항상 실시간이라, 의미검색이 꺼져도 자동으로 BM25만으로 동작합니다.

## License

MIT
