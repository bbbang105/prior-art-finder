"use client";

import { useChat } from "@ai-sdk/react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

const EXAMPLES = [
  "예전에 푸시 알림 어떻게 구현했지?",
  "OAuth 소셜 로그인 붙일 때 뭐 했었지?",
  "CI/CD 배포 파이프라인 어떻게 짰더라",
];

function textOf(parts: { type: string; text?: string }[]): string {
  return parts
    .filter((p) => p.type === "text")
    .map((p) => p.text ?? "")
    .join("");
}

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
      {empty ? (
        <section className="flex flex-1 flex-col items-center justify-center text-center">
          <h1 className="text-3xl font-semibold tracking-tight">기억</h1>
          <p className="mt-3 max-w-md text-sm text-neutral-500 dark:text-neutral-400">
            이미 풀었던 걸 다시 찾아요. 내 노트와 대화하듯 물어보세요.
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
        <section className="flex-1 space-y-6 overflow-y-auto py-8">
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
                <div className="prose-chat max-w-[90%] text-[15px] leading-relaxed">
                  <ReactMarkdown>{textOf(m.parts)}</ReactMarkdown>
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
          내 Obsidian 노트에서 찾아 출처와 함께 답합니다.
        </p>
      </form>
    </main>
  );
}

function Dot() {
  return <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current" />;
}
