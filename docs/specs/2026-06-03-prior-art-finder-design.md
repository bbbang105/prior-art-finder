# Prior-Art Finder — 설계 문서

- 작성일: 2026-06-03
- 상태: 설계 승인 (구현 플랜 대기)
- 한 줄: **Obsidian vault에 쌓인 과거 프로젝트 해법(PR·트러블슈팅·plan/spec)을 키워드로 검색해, MyApp 개발 중 "이거 전에 어떻게 했지?"에 출처와 함께 답하는 도구.**

## 1. 배경 / 문제

1인 개발자가 MyApp를 만들며 **이미 다른 프로젝트(ProjectA·ProjectC·ProjectB 등)에서 푼 문제를 재차 푼다.** 예시(전부 vault에 존재):

| MyApp 필요 | 이미 푼 곳 |
|---|---|
| FCM/Web Push | ProjectA PR-66, PR-51/52, PR-53 |
| OG 썸네일 동적생성 | ProjectA PR-55, PR-35 |
| ARM64 CI/Docker | ProjectC PR-05 |
| 소셜 OAuth | ProjectA PR-2 |
| RSS/스케줄러/큐 | ProjectA PR-6, pg-boss 트러블슈팅 |
| Sentry | ProjectA PR-42/43 |

vault는 2026-06-03 LLM-wiki로 구조화됨 — 1,400여 노트에 `domain`/`kind` 프론트매터 stamp 완료, 14개 도메인 index, Obsidian CLI 접근 가능. 이 구조를 활용한다.

## 2. 목표 / 비목표

**목표**
- 자연어/키워드 질의 → 관련 과거 노트를 BM25 랭킹으로 검색.
- `domain`/`kind` 필터 (예: MyApp 제외, doc만, ProjectA만).
- 결과를 **합성된 how-to + 함정 + 출처 링크**로 제시(합성은 엣지에서).
- Claude Code에서 즉시 사용 + 얇은 웹 알파.

**비목표 (v1)**
- 임베딩/벡터 검색 (키워드+BM25로 시작).
- 실제 코드 레포/커밋 인덱싱 (vault 노트만).
- 멀티유저/배포 (로컬 단독 실행).

## 3. 결정 사항 (브레인스토밍 확정)

| 항목 | 결정 |
|---|---|
| 형태 | **둘 다** — 공용 코어 + Claude Code 어댑터 + 웹 셸 |
| 검색 | **키워드 + 구조필터** (minisearch BM25), 쿼리 확장은 엣지(LLM) |
| 출력 | **합성된 답**(how-to + 함정 + 출처). 코어=검색만, 합성=엣지 |
| 소스 | vault `.md`만 (Daily·이미지·`_index`·Templates·my-claude-feedback 제외) |
| 접근 | 코어는 vault 파일 **직접 읽기**(Obsidian 실행 불필요); CC 스킬은 본문 read에 Obsidian CLI 사용 |

## 4. 아키텍처 (접근법 B: 코드 코어 + 얇은 어댑터)

```
~/Desktop/prior-art-finder/
├── core/                 # 순수 검색 라이브러리 (LLM 없음, 결정적)
│   ├── loadVault.ts        # vault .md → Doc[] (frontmatter + body 파싱, 제외 규칙)
│   ├── search.ts           # search(query, filters) → Hit[]  (minisearch BM25)
│   ├── types.ts            # Doc, Hit, Filters
│   └── *.test.ts           # 픽스처 미니 vault 단위테스트
├── cli/
│   └── prior-art.ts        # node 진입점 → JSON 결과 (CC 스킬이 호출)
├── web/                  # Next.js (Phase 2 알파)
└── package.json
```

- **스택**: TypeScript + Node. 웹은 Next.js(Phase 2).
- **코어 의존성**: `gray-matter`(frontmatter) · `fast-glob`(파일 수집) · `minisearch`(인메모리 BM25). 외부 API·벡터 0.
- **vault 경로**: 환경변수 `VAULT_PATH` 또는 설정 파일. 기본 `~/Documents/Obsidian Vault`.

## 5. 데이터 흐름

**Claude Code 경로 (Phase 1, 주력)**
1. MyApp 작업 중 `/prior-art "FCM 푸시 전에 어떻게 했지"` (또는 Claude에게 질문).
2. Claude가 쿼리 확장 → `[FCM, 푸시, 알림, push, firebase, notification]`.
3. 스킬이 `node cli/prior-art.ts "FCM 푸시 알림 firebase push" --exclude-domain=MyApp --limit=8` 실행.
4. 코어: vault 인덱스 검색 → top N JSON `{path,title,domain,kind,score,snippet}`.
5. Claude가 top 노트 본문을 Obsidian CLI(`obsidian read`)로 읽어 → "이렇게 했음 + 함정 + `[[출처]]`" 합성.

**웹 경로 (Phase 2)**
1. 검색창 입력 → 서버에서 `core.search()` 직접(파일 읽기).
2. 랭킹 결과 카드 표시.
3. (선택) "how-to로 풀어줘" → Haiku가 top 노트로 합성.

## 6. 핵심 컴포넌트 (코어)

### `loadVault(vaultPath): Doc[]`
- glob `**/*.md`. **제외**: 경로에 `/Daily/`·날짜파일명, `_index.md`/`_schema`/`_log`, `98.Assets/`, `Templates`, `my-claude-feedback`.
- 각 파일: gray-matter로 frontmatter(`domain`,`kind`,`title`) + body. title 없으면 첫 H1 또는 파일명.
- 반환 `Doc{ path, title, domain, kind, body }`. 1,400개 → 인메모리 캐시(파일 mtime 기반 무효화는 v1 생략, 매 실행 로드).

### `search(query, filters): Hit[]`
- minisearch 인덱스: fields `title`(boost 3), `body`(boost 1). storeFields: domain,kind,title,path.
- 옵션: `prefix:true`, `fuzzy:0.2`.
- 필터: `excludeDomain?`, `includeDomain?`, `includeKind?`, `limit=8`.
- 각 Hit: `{ path, title, domain, kind, score, snippet }`. snippet = 첫 매칭 텀 주변 ±1~2줄.

### `cli/prior-art.ts`
- 실행: `tsx cli/prior-art.ts "<query>" [--exclude-domain=X] [--include-kind=pr] [--limit=N]` → stdout JSON(Hit[]). (`tsx`로 빌드 없이 실행; 배포 시 `tsc` 컴파일 후 `node dist/...`.)
- vault 경로는 `VAULT_PATH` env 또는 기본값(`~/Documents/Obsidian Vault`).
- 매 호출 시 vault 재로드(1,400개 ~순식간). 캐시 무효화는 v2.

## 7. Claude Code 스킬 (`prior-art`)

- 수동 호출 전용. `/prior-art <질문>`.
- 동작: ① 질문을 키워드로 확장 ② `node cli/prior-art.ts` 호출 ③ top 노트 본문 Obsidian CLI로 read ④ "이렇게 했음 + 함정 + 출처" 한국어 합성. 기본 `--exclude-domain=MyApp`.
- Obsidian 미실행 시 본문 read 실패 → snippet만으로 합성 + 안내.

## 8. 에러 처리

- vault 경로 부재/접근불가 → 명확한 에러 + 설정 방법 안내.
- 검색 결과 0 → "키워드를 넓히거나 필터를 풀어보라" 힌트.
- frontmatter 파싱 실패 노트 → 해당 노트만 skip, 로드 카운트에 경고 표기.
- 코어는 Obsidian 실행 **불필요**(파일 직접). 스킬의 본문 read만 Obsidian 의존 → 실패 시 graceful degrade.

## 9. 테스트 전략 (TDD)

- **코어 우선 TDD**: `tests/fixtures/`에 미니 vault(노트 5~6개: 서로 다른 domain/kind) → `search()`가 기대 순위·필터 반환하는지 단위테스트.
- loadVault: 제외 규칙(Daily/이미지/_index) 정확히 거르는지 테스트.
- CLI: 인자 파싱 + JSON 출력 스모크 테스트.
- 웹/스킬은 코어 위 얇은 층 — 통합 스모크만.

## 10. 빌드 순서 (단계)

- **Phase 1** — core + cli + Claude Code 스킬. (MyApp 개발에 즉시 유용. 이 spec의 1차 구현 범위)
- **Phase 2** — 웹 알파(Next.js): core import, 검색창 + 결과카드 + 선택적 Haiku 합성.

> Phase 1을 먼저 구현 플랜으로 만들어 완성·검증 후 Phase 2 착수.

## 11. 성공 기준

- "MyApp에 FCM 푸시 붙이려는데 전에 어떻게 했지?" → ProjectA PR-66/51/52를 출처와 함께, 함정(SW 설정 환경변수 주입 등)까지 짚어 답한다.
- 오탐(엉뚱한 노트) 낮고, `--exclude-domain=MyApp`로 과거 프로젝트만 좁혀진다.
- 코어 단위테스트 통과.
