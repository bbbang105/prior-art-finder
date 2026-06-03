"use client";

import { useChat } from "@ai-sdk/react";
import { isToolUIPart } from "ai";
import type { UIMessage } from "ai";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import rehypeHighlight from "rehype-highlight";

const EXAMPLES = [
  "예전에 푸시 알림 어떻게 구현했지?",
  "OAuth 소셜 로그인 붙일 때 뭐 했었지?",
  "CI/CD 배포 파이프라인 어떻게 짰더라",
];

type SessionMeta = {
  id: string;
  title: string | null;
  memo: string | null;
  updated_at: string;
};

type Hit = {
  path: string;
  title: string;
  domain: string | null;
  kind: string | null;
  score: number;
  url?: string;
  excerpt?: string;
};

export default function Page() {
  const [sessions, setSessions] = useState<SessionMeta[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [facets, setFacets] = useState<{ domains: string[]; kinds: string[] }>({
    domains: [],
    kinds: [],
  });
  const [filters, setFilters] = useState<{ includeDomain?: string; includeKind?: string }>({});
  const [recent, setRecent] = useState<{ title: string; url: string }[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const refreshSessions = useCallback(async () => {
    try {
      const r = await fetch("/api/sessions");
      const d = await r.json();
      setSessions(d.sessions ?? []);
    } catch {
      /* ignore */
    }
  }, []);

  const { messages, sendMessage, setMessages, status, error, stop } = useChat({
    onFinish: refreshSessions,
  });
  const [input, setInput] = useState("");
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    refreshSessions();
  }, [refreshSessions]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  // Cmd/Ctrl+K focuses the input.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // Facets (filter options) + recent notes for the empty state.
  useEffect(() => {
    fetch("/api/facets")
      .then((r) => r.json())
      .then((d) => setFacets({ domains: d.domains ?? [], kinds: d.kinds ?? [] }))
      .catch(() => {});
    fetch("/api/recent")
      .then((r) => r.json())
      .then((d) => setRecent(d.notes ?? []))
      .catch(() => {});
  }, []);

  // Auto-grow the input textarea up to a max height.
  useEffect(() => {
    const ta = inputRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
  }, [input]);

  async function loadSession(id: string) {
    setActiveId(id);
    setSidebarOpen(false);
    const r = await fetch(`/api/sessions/${id}`);
    const d = await r.json();
    setMessages(
      (d.messages ?? []).map(
        (m: { id: string; role: string; parts: unknown }) =>
          ({ id: m.id, role: m.role, parts: m.parts }) as UIMessage,
      ),
    );
  }

  function newChat() {
    setActiveId(null);
    setMessages([]);
    setSidebarOpen(false);
    inputRef.current?.focus();
  }

  async function deleteSession(id: string) {
    await fetch(`/api/sessions/${id}`, { method: "DELETE" });
    if (id === activeId) newChat();
    refreshSessions();
  }

  async function submit(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    let id = activeId;
    if (!id) {
      const r = await fetch("/api/sessions", { method: "POST" });
      id = (await r.json()).session.id as string;
      setActiveId(id);
    }
    sendMessage({ text: t }, { body: { sessionId: id, filters } });
    setInput("");
    refreshSessions();
  }

  const active = sessions.find((s) => s.id === activeId) ?? null;
  const empty = messages.length === 0;

  return (
    <div className="flex h-dvh">
      <Sidebar
        sessions={sessions}
        activeId={activeId}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelect={loadSession}
        onNew={newChat}
        onDelete={deleteSession}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-line px-4 py-3">
          <button
            onClick={() => setSidebarOpen(true)}
            className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface md:hidden"
            aria-label="세션 목록"
          >
            ☰
          </button>
          <HippoMark size={24} />
          <span className="text-[15px] font-semibold tracking-tight">Hippo</span>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <button
              onClick={newChat}
              className="rounded-lg border border-line px-2.5 py-1 text-sm text-muted transition hover:border-accent/60 hover:text-accent"
            >
              + 새 대화
            </button>
          </div>
        </header>

        {active && !empty && (
          <SessionBar session={active} onChange={refreshSessions} />
        )}

        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-hidden px-4">
          {empty ? (
            <section className="flex flex-1 flex-col items-center justify-center text-center">
              <HippoMark size={60} />
              <h1 className="mt-5 text-[26px] font-semibold tracking-tight">
                무엇을 찾고 있나요?
              </h1>
              <p className="mt-2 max-w-md text-sm text-muted">
                이미 풀었던 걸 Hippo가 내 노트에서 찾아줘요.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    onClick={() => submit(ex)}
                    className="rounded-full border border-line bg-surface/40 px-3.5 py-1.5 text-sm text-muted transition hover:border-accent/60 hover:text-accent"
                  >
                    {ex}
                  </button>
                ))}
              </div>
              {recent.length > 0 && (
                <div className="mt-10 w-full max-w-xl">
                  <p className="mb-2 text-xs text-faint">최근 노트</p>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {recent.map((n) => (
                      <a
                        key={n.url}
                        href={n.url}
                        title="Obsidian에서 열기"
                        className="max-w-[220px] truncate rounded-full border border-line px-3 py-1 text-xs text-muted transition hover:border-accent/60 hover:text-accent"
                      >
                        {n.title}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </section>
          ) : (
            <section className="flex-1 space-y-5 overflow-y-auto py-6">
              {messages.map((m, mi) => (
                <div
                  key={m.id}
                  className={m.role === "user" ? "flex justify-end" : "flex justify-start"}
                >
                  {m.role === "user" ? (
                    <div className="max-w-[80%] rounded-2xl bg-surface px-4 py-2.5 text-[15px]">
                      {textOf(m.parts)}
                    </div>
                  ) : (
                    <div className="w-full max-w-[92%] space-y-2.5">
                      {m.parts.map((part, i) =>
                        part.type === "text" ? (
                          <Answer
                            key={i}
                            text={part.text}
                            streaming={
                              busy && mi === messages.length - 1 && status === "streaming"
                            }
                          />
                        ) : isToolUIPart(part) ? (
                          <SearchStep key={i} part={part} />
                        ) : null,
                      )}
                    </div>
                  )}
                </div>
              ))}
              {status === "submitted" && (
                <div className="flex gap-1 text-faint" aria-label="생각 중">
                  <Dot /> <Dot /> <Dot />
                </div>
              )}
              {error && (
                <p className="rounded-lg border border-line bg-surface/40 px-3 py-2 text-sm text-muted">
                  오류가 발생했어요. Obsidian 앱 실행·키/설정을 확인하고 다시 시도해주세요.
                </p>
              )}
              <div ref={endRef} />
            </section>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(input);
            }}
            className="sticky bottom-0 bg-bg pb-6 pt-2"
          >
            {busy && (
              <div className="mb-2 flex justify-center">
                <button
                  type="button"
                  onClick={stop}
                  className="rounded-full border border-line bg-bg px-3 py-1 text-xs text-muted transition hover:border-accent/60 hover:text-accent"
                >
                  ■ 정지
                </button>
              </div>
            )}
            {(facets.domains.length > 0 || facets.kinds.length > 0) && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-faint">필터</span>
                <select
                  value={filters.includeDomain ?? ""}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, includeDomain: e.target.value || undefined }))
                  }
                  className="rounded-md border border-line bg-bg px-2 py-1 text-muted outline-none"
                >
                  <option value="">도메인 전체</option>
                  {facets.domains.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={filters.includeKind ?? ""}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, includeKind: e.target.value || undefined }))
                  }
                  className="rounded-md border border-line bg-bg px-2 py-1 text-muted outline-none"
                >
                  <option value="">종류 전체</option>
                  {facets.kinds.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                {(filters.includeDomain || filters.includeKind) && (
                  <button
                    type="button"
                    onClick={() => setFilters({})}
                    className="text-accent"
                  >
                    초기화
                  </button>
                )}
              </div>
            )}
            <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface/30 px-3 py-2 transition focus-within:border-accent/70 focus-within:ring-4 focus-within:ring-accent/10">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submit(input);
                  }
                }}
                rows={1}
                placeholder="무엇을 찾고 있나요?  (⌘K)"
                aria-label="질문 입력"
                className="max-h-[200px] flex-1 resize-none overflow-y-auto bg-transparent py-1.5 text-[15px] outline-none placeholder:text-faint"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="보내기"
                className="mb-0.5 grid h-8 w-8 place-items-center rounded-lg bg-accent text-accent-fg transition hover:opacity-90 disabled:opacity-30"
              >
                ↑
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-faint">
              출처를 누르면 Obsidian에서 열려요 · 대화는 로컬 DB에 저장됩니다
            </p>
          </form>
        </div>
      </main>
    </div>
  );
}

/* ── Sidebar ── */
function Sidebar({
  sessions,
  activeId,
  open,
  onClose,
  onSelect,
  onNew,
  onDelete,
}: {
  sessions: SessionMeta[];
  activeId: string | null;
  open: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}) {
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-10 bg-black/30 md:hidden" onClick={onClose} />
      )}
      <aside
        className={`${
          open ? "translate-x-0" : "-translate-x-full"
        } fixed inset-y-0 left-0 z-20 flex w-64 flex-col border-r border-line bg-bg transition-transform md:static md:translate-x-0`}
      >
        <div className="flex items-center gap-2 px-3 py-3">
          <HippoMark size={22} />
          <span className="text-sm font-semibold">Hippo</span>
          <button
            onClick={onNew}
            className="ml-auto rounded-lg border border-line px-2 py-1 text-xs text-muted transition hover:border-accent/60 hover:text-accent"
          >
            + 새 대화
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 pb-3">
          {sessions.length === 0 && (
            <p className="px-2 py-3 text-xs text-faint">대화가 아직 없어요.</p>
          )}
          {sessions.map((s) => (
            <div
              key={s.id}
              className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm transition ${
                s.id === activeId ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface"
              }`}
            >
              <button
                onClick={() => onSelect(s.id)}
                className="min-w-0 flex-1 truncate text-left"
                title={s.memo ?? undefined}
              >
                {s.title || "새 대화"}
              </button>
              <button
                onClick={() => onDelete(s.id)}
                className="shrink-0 text-faint opacity-0 transition hover:text-accent group-hover:opacity-100"
                aria-label="삭제"
              >
                ✕
              </button>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}

/* ── Editable title + memo for the active session ── */
function SessionBar({
  session,
  onChange,
}: {
  session: SessionMeta;
  onChange: () => void;
}) {
  const [title, setTitle] = useState(session.title ?? "");
  const [memo, setMemo] = useState(session.memo ?? "");
  useEffect(() => {
    setTitle(session.title ?? "");
    setMemo(session.memo ?? "");
  }, [session.id, session.title, session.memo]);

  async function save(fields: { title?: string; memo?: string }) {
    await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    onChange();
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-3">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => title !== (session.title ?? "") && save({ title })}
        placeholder="제목"
        className="w-full bg-transparent text-[17px] font-semibold tracking-tight outline-none placeholder:text-faint"
      />
      <input
        value={memo}
        onChange={(e) => setMemo(e.target.value)}
        onBlur={() => memo !== (session.memo ?? "") && save({ memo })}
        placeholder="메모 추가…"
        className="mt-0.5 w-full bg-transparent text-[13px] text-muted outline-none placeholder:text-faint"
      />
    </div>
  );
}

/* ── Assistant answer (markdown + code highlight + copy + caret) ── */
function Answer({ text, streaming }: { text: string; streaming?: boolean }) {
  const [copied, setCopied] = useState(false);
  if (!text.trim()) return null;
  return (
    <div className="group relative">
      <div className={`prose-chat ${streaming ? "caret" : ""}`}>
        <ReactMarkdown
          rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
          urlTransform={(url) =>
            url.startsWith("obsidian://") ? url : defaultUrlTransform(url)
          }
          components={{
            a: ({ href, children }) => (
              <a
                href={href}
                title={href?.startsWith("obsidian://") ? "Obsidian에서 열기" : href}
              >
                {children}
              </a>
            ),
          }}
        >
          {text}
        </ReactMarkdown>
      </div>
      <button
        onClick={() => {
          navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
        className="mt-1.5 text-xs text-faint opacity-0 transition hover:text-accent group-hover:opacity-100"
      >
        {copied ? "복사됨" : "복사"}
      </button>
    </div>
  );
}

/* ── One search step (clickable results + hover preview) ── */
function SearchStep({
  part,
}: {
  part: { state: string; input?: unknown; output?: unknown };
}) {
  const query = (part.input as { query?: string } | undefined)?.query ?? "";
  const out = part.output as { mode?: string; hits?: Hit[] } | undefined;
  const hits = out?.hits ?? [];
  const done = part.state === "output-available";

  return (
    <div className="rounded-xl border border-line bg-surface/40 px-3.5 py-2.5 text-[13px]">
      <div className="flex items-center gap-1.5 text-muted">
        <span className="text-accent">🔎</span>
        <span className="font-medium">노트 검색</span>
        {query && (
          <code className="rounded bg-accent-soft px-1.5 py-0.5 text-[12px] text-accent">
            {query}
          </code>
        )}
        {!done && <span className="text-faint">…</span>}
        {done && (
          <span className="ml-auto text-[12px] text-faint">
            {out?.mode === "hybrid" ? "hybrid · " : ""}
            {hits.length}개 발견
          </span>
        )}
      </div>
      {done && hits.length > 0 && (
        <ul className="mt-2 space-y-1">
          {hits.map((h) => (
            <li key={h.path} className="flex items-center gap-2 text-muted">
              <span className="shrink-0 tabular-nums text-[11px] text-faint">
                {h.score.toFixed(2)}
              </span>
              {(h.domain || h.kind) && (
                <span className="shrink-0 rounded bg-surface px-1.5 text-[11px] text-faint">
                  {[h.domain, h.kind].filter(Boolean).join("/")}
                </span>
              )}
              {h.url ? (
                <a
                  href={h.url}
                  title={h.excerpt ? `${h.excerpt}\n\n— 클릭하면 Obsidian에서 열림` : "Obsidian에서 열기"}
                  className="truncate text-fg/80 underline-offset-2 hover:text-accent hover:underline"
                >
                  {h.title}
                </a>
              ) : (
                <span className="truncate" title={h.excerpt}>
                  {h.title}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ── Light/dark toggle ── */
function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    const el = document.documentElement;
    if (el.classList.contains("dark")) setDark(true);
    else if (el.classList.contains("light")) setDark(false);
    else setDark(window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, []);
  function toggle() {
    const next = !dark;
    setDark(next);
    const el = document.documentElement;
    el.classList.remove("dark", "light");
    el.classList.add(next ? "dark" : "light");
    try {
      localStorage.setItem("hippo-theme", next ? "dark" : "light");
    } catch {
      /* ignore */
    }
  }
  return (
    <button
      onClick={toggle}
      className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-surface hover:text-accent"
      aria-label="테마 전환"
    >
      {dark ? "☀" : "☾"}
    </button>
  );
}

function HippoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#0a0a0a" className="dark:fill-white" />
      <g className="fill-white dark:fill-[#0a0a0a]">
        <circle cx="23" cy="21" r="4.5" />
        <circle cx="41" cy="21" r="4.5" />
        <rect x="15" y="21" width="34" height="27" rx="13.5" />
      </g>
      <g className="fill-[#0a0a0a] dark:fill-white">
        <circle cx="27" cy="30.5" r="2.3" />
        <circle cx="37" cy="30.5" r="2.3" />
        <ellipse cx="28" cy="41" rx="2.1" ry="2.7" />
        <ellipse cx="36" cy="41" rx="2.1" ry="2.7" />
      </g>
    </svg>
  );
}

function textOf(parts: { type: string; text?: string }[]): string {
  return parts
    .filter((p) => p.type === "text")
    .map((p) => p.text ?? "")
    .join("");
}

function Dot() {
  return <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current" />;
}
