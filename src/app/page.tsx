"use client";

import { useChat } from "@ai-sdk/react";
import { isToolUIPart } from "ai";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

const EXAMPLES = [
  "예전에 푸시 알림 어떻게 구현했지?",
  "OAuth 소셜 로그인 붙일 때 뭐 했었지?",
  "CI/CD 배포 파이프라인 어떻게 짰더라",
];

type Hit = {
  path: string;
  title: string;
  domain: string | null;
  kind: string | null;
  score: number;
};

export default function Page() {
  const { messages, sendMessage, status, error } = useChat();
  const [input, setInput] = useState("");
  const busy = status === "submitted" || status === "streaming";
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  function submit(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    sendMessage({ text: t });
    setInput("");
  }

  const empty = messages.length === 0;

  return (
    <main className="mx-auto flex h-dvh max-w-3xl flex-col px-4">
      <header className="flex items-center gap-2 py-4">
        <HippoMark size={26} />
        <span className="text-[15px] font-semibold tracking-tight">Hippo</span>
      </header>
      {empty ? (
        <section className="flex flex-1 flex-col items-center justify-center text-center">
          <HippoMark size={56} />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">
            무엇을 찾고 있나요?
          </h1>
          <p className="mt-2 max-w-md text-sm text-neutral-500 dark:text-neutral-400">
            이미 풀었던 걸 Hippo가 내 노트에서 찾아줘요.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                onClick={() => submit(ex)}
                className="rounded-full border border-neutral-200 px-3.5 py-1.5 text-sm text-neutral-600 transition hover:border-neutral-400 hover:text-neutral-900 dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-neutral-600 dark:hover:text-neutral-100"
              >
                {ex}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="flex-1 space-y-5 overflow-y-auto py-8">
          {messages.map((m) => (
            <div
              key={m.id}
              className={m.role === "user" ? "flex justify-end" : "flex justify-start"}
            >
              {m.role === "user" ? (
                <div className="max-w-[80%] rounded-2xl bg-neutral-100 px-4 py-2.5 text-[15px] dark:bg-neutral-900">
                  {textOf(m.parts)}
                </div>
              ) : (
                <div className="w-full max-w-[92%] space-y-2.5">
                  {m.parts.map((part, i) => {
                    if (part.type === "text") {
                      return (
                        <div key={i} className="prose-chat text-[15px] leading-relaxed">
                          <ReactMarkdown>{part.text}</ReactMarkdown>
                        </div>
                      );
                    }
                    if (isToolUIPart(part)) {
                      return <SearchStep key={i} part={part} />;
                    }
                    return null;
                  })}
                </div>
              )}
            </div>
          ))}
          {status === "submitted" && (
            <div className="flex justify-start">
              <span className="inline-flex gap-1 text-neutral-400" aria-label="생각 중">
                <Dot /> <Dot /> <Dot />
              </span>
            </div>
          )}
          {error && (
            <p className="text-sm text-neutral-500">
              오류가 발생했어요. 키/설정을 확인하고 다시 시도해주세요.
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
        className="sticky bottom-0 bg-white pb-6 pt-2 dark:bg-[#0a0a0a]"
      >
        <div className="flex items-end gap-2 rounded-2xl border border-neutral-200 px-3 py-2 focus-within:border-neutral-400 dark:border-neutral-800 dark:focus-within:border-neutral-600">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit(input);
              }
            }}
            rows={1}
            placeholder="무엇을 찾고 있나요?"
            aria-label="질문 입력"
            className="max-h-40 flex-1 resize-none bg-transparent py-1.5 text-[15px] outline-none placeholder:text-neutral-400"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="보내기"
            className="mb-0.5 grid h-8 w-8 place-items-center rounded-lg bg-neutral-900 text-white transition disabled:opacity-30 dark:bg-white dark:text-neutral-900"
          >
            ↑
          </button>
        </div>
        <p className="mt-2 text-center text-xs text-neutral-400">
          내 Obsidian 노트를 검색해 출처와 함께 답합니다.
        </p>
      </form>
    </main>
  );
}

/** Renders one searchVault tool call as a ChatGPT/Claude-style "search step". */
function SearchStep({
  part,
}: {
  part: { state: string; input?: unknown; output?: unknown };
}) {
  const query =
    (part.input as { query?: string } | undefined)?.query ?? "";
  const hits =
    (part.output as { hits?: Hit[] } | undefined)?.hits ?? [];
  const done = part.state === "output-available";

  return (
    <div className="rounded-xl border border-neutral-200 bg-neutral-50/60 px-3.5 py-2.5 text-[13px] dark:border-neutral-800 dark:bg-neutral-900/40">
      <div className="flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400">
        <span>🔎</span>
        <span className="font-medium">노트 검색</span>
        {query && (
          <code className="rounded bg-neutral-200/70 px-1.5 py-0.5 text-[12px] text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
            {query}
          </code>
        )}
        {!done && <span className="text-neutral-400">…</span>}
        {done && (
          <span className="ml-auto text-[12px] text-neutral-400">
            {hits.length}개 발견
          </span>
        )}
      </div>
      {done && hits.length > 0 && (
        <ul className="mt-2 space-y-1">
          {hits.map((h) => (
            <li key={h.path} className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
              <span className="shrink-0 tabular-nums text-[11px] text-neutral-400">
                {h.score.toFixed(1)}
              </span>
              {(h.domain || h.kind) && (
                <span className="shrink-0 rounded bg-neutral-200/70 px-1.5 text-[11px] dark:bg-neutral-800">
                  {[h.domain, h.kind].filter(Boolean).join("/")}
                </span>
              )}
              <span className="truncate">{h.title}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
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
