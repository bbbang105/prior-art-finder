import { anthropic } from "@ai-sdk/anthropic";
import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import {
  streamText,
  convertToModelMessages,
  tool,
  stepCountIs,
  type LanguageModel,
  type UIMessage,
} from "ai";
import { z } from "zod";
import path from "node:path";
import { loadVault } from "@/core/loadVault";
import { buildIndex, search } from "@/core/search";
import { semanticSearch, rrf } from "@/retrieval/semantic";
import { appendMessage, setTitleIfEmpty } from "@/server/sessions";

/** Deep link that opens the note in the Obsidian app. */
function obsidianUrl(vaultPath: string, relPath: string): string {
  return `obsidian://open?path=${encodeURIComponent(path.join(vaultPath, relPath))}`;
}

// Node runtime: the retrieval layer reads the vault from the filesystem.
export const runtime = "nodejs";
export const maxDuration = 60;

const TOP_K = 6;
const BODY_CHARS = 1200;
const MAX_STEPS = 5;
const useBedrock = process.env.USE_BEDROCK === "1";
const useSemantic = process.env.USE_SEMANTIC === "1";

// Provider: AWS Bedrock (AWS node credential chain — honors AWS_PROFILE / env /
// SSO / role) or the Anthropic API.
function chatModel(): LanguageModel {
  if (useBedrock) {
    const bedrock = createAmazonBedrock({
      region: process.env.AWS_REGION,
      credentialProvider: fromNodeProviderChain(),
    });
    return bedrock(
      process.env.BEDROCK_MODEL_ID ??
        "us.anthropic.claude-haiku-4-5-20251001-v1:0",
    );
  }
  return anthropic(process.env.ANTHROPIC_MODEL ?? "claude-haiku-4-5-20251001");
}

export async function POST(req: Request) {
  if (!useBedrock && !process.env.ANTHROPIC_API_KEY) {
    return new Response(
      "ANTHROPIC_API_KEY가 없습니다. .env.example을 .env.local로 복사해 키를 넣거나, USE_BEDROCK=1 로 AWS Bedrock을 사용하세요.",
      { status: 500 },
    );
  }
  const vaultPath = process.env.VAULT_PATH;
  if (!vaultPath) {
    return new Response("VAULT_PATH가 설정되지 않았습니다.", { status: 500 });
  }

  let messages: UIMessage[];
  let sessionId: string | undefined;
  let filters: { excludeDomain?: string; includeDomain?: string; includeKind?: string } = {};
  try {
    const body = await req.json();
    messages = body.messages;
    sessionId = typeof body.sessionId === "string" ? body.sessionId : undefined;
    if (body.filters && typeof body.filters === "object") filters = body.filters;
    if (!Array.isArray(messages)) throw new Error("messages must be an array");
  } catch {
    return new Response("잘못된 요청입니다.", { status: 400 });
  }

  // Persist the incoming user turn (the latest message) + derive a title.
  if (sessionId) {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (lastUser) {
      await appendMessage(sessionId, "user", lastUser.parts);
      const text = lastUser.parts
        .filter((p): p is { type: "text"; text: string } => p.type === "text")
        .map((p) => p.text)
        .join(" ");
      if (text.trim()) await setTitleIfEmpty(sessionId, text);
    }
  }

  // Build the index once per request; the search tool reuses it across steps.
  const t0 = Date.now();
  const docs = loadVault(vaultPath);
  const idx = buildIndex(docs);
  const byPath = new Map(docs.map((d) => [d.path, d]));
  const modelLabel = useBedrock
    ? `bedrock:${process.env.BEDROCK_MODEL_ID ?? "us.anthropic.claude-haiku-4-5-20251001-v1:0"}`
    : `anthropic:${process.env.ANTHROPIC_MODEL ?? "claude-haiku-4-5-20251001"}`;
  console.info(
    `\n[hippo] ▶ request · model=${modelLabel} · vault=${docs.length} notes · indexed in ${Date.now() - t0}ms`,
  );

  // The model-driven search tool: it expands the question into keywords itself
  // (query expansion), and may call this multiple times. Each call is surfaced
  // to the UI as a "search step".
  const searchVault = tool({
    description:
      "사용자의 Obsidian 노트를 키워드로 검색한다. 질문을 키워드(동의어·영문/한글 포함)로 펼쳐서 호출하고, 더 찾고 싶으면 다른 키워드로 여러 번 호출해도 된다.",
    inputSchema: z.object({
      query: z
        .string()
        .describe("공백으로 구분한 검색 키워드 (동의어 포함 권장)"),
    }),
    execute: async ({ query }) => {
      const keyword = search(idx, query, { ...filters, limit: TOP_K * 2 });
      let hits = keyword.slice(0, TOP_K);
      let mode = "bm25";
      if (useSemantic) {
        try {
          const sem = await semanticSearch(query, TOP_K * 2, filters);
          hits = rrf([keyword, sem], TOP_K); // keyword + vector fusion
          mode = "hybrid";
        } catch (e) {
          console.warn(
            `[hippo]   semantic search unavailable (keyword only): ${(e as Error).message}`,
          );
        }
      }
      console.info(`[hippo]   🔎 searchVault("${query}") [${mode}] → ${hits.length} hits`);
      hits.forEach((h, i) =>
        console.info(
          `  [${i + 1}] ${h.score.toFixed(3).padStart(6)}  ${h.domain ?? "-"}/${h.kind ?? "-"}  ${h.path}`,
        ),
      );
      return {
        query,
        mode,
        hits: hits.map((h) => ({
          path: h.path,
          title: h.title,
          domain: h.domain,
          kind: h.kind,
          score: h.score,
          url: obsidianUrl(vaultPath, h.path),
          excerpt: (byPath.get(h.path)?.body ?? h.snippet).slice(0, BODY_CHARS),
        })),
      };
    },
  });

  const system = [
    "너는 사용자가 자신이 과거에 직접 쓴 작업 노트(PR·트러블슈팅·설계 등)를 떠올리도록 돕는 비서다.",
    "반드시 먼저 `searchVault` 도구로 관련 노트를 검색한 뒤에 답한다. 질문을 키워드로 펼쳐(동의어·영문/한글) 검색하고, 결과가 부족하면 다른 키워드로 한두 번 더 검색한다.",
    "검색으로 찾은 노트의 내용만 근거로 한국어로 답한다. 거기 없는 내용은 지어내지 마라.",
    "출처는 검색 결과의 `url` 값을 써서 `[노트제목](url)` 마크다운 링크로 표기한다(클릭하면 Obsidian에서 열림). `[[경로]]` 위키링크 형식은 쓰지 마라.",
    "답변 구조: **이렇게 했었음** → **⚠ 함정**(있으면) → **📎 출처**(사용한 노트들을 위 링크 형식으로 나열).",
    "검색해도 관련 노트가 없으면 솔직히 '과거 기록을 못 찾았어요'라고 답한다.",
  ].join("\n");

  const result = streamText({
    model: chatModel(),
    system,
    messages: await convertToModelMessages(messages),
    tools: { searchVault },
    stopWhen: stepCountIs(MAX_STEPS),
    onFinish({ usage, finishReason }) {
      console.info(
        `[hippo] ✓ done · ${finishReason} · tokens in/out=${usage?.inputTokens ?? "?"}/${usage?.outputTokens ?? "?"} · ${Date.now() - t0}ms total\n`,
      );
    },
  });

  return result.toUIMessageStreamResponse({
    originalMessages: messages,
    onFinish: async ({ responseMessage }) => {
      if (sessionId) {
        await appendMessage(sessionId, "assistant", responseMessage.parts);
      }
    },
  });
}
