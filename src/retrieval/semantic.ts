import { db } from "@/db";
import { embed, toVectorLiteral } from "@/embed/ollama";
import type { Hit } from "@/core/types";

/** Semantic search over pgvector (cosine). Returns hits without snippet/body. */
export async function semanticSearch(query: string, limit = 6): Promise<Hit[]> {
  const vec = toVectorLiteral(await embed(query));
  const { rows } = await db().query(
    `SELECT path, title, domain, kind,
            1 - (embedding <=> $1::vector) AS score
       FROM notes
      ORDER BY embedding <=> $1::vector
      LIMIT $2`,
    [vec, limit],
  );
  return rows.map((r) => ({
    path: r.path as string,
    title: r.title as string,
    domain: (r.domain as string) ?? null,
    kind: (r.kind as string) ?? null,
    score: Math.round(Number(r.score) * 1000) / 1000,
    snippet: "",
  }));
}

/**
 * Reciprocal Rank Fusion of multiple ranked lists (keyword + semantic).
 * Robust to differing score scales — combines by rank, not raw score.
 */
export function rrf(lists: Hit[][], limit: number, k = 60): Hit[] {
  const acc = new Map<string, { hit: Hit; score: number }>();
  for (const list of lists) {
    list.forEach((hit, i) => {
      const add = 1 / (k + i + 1);
      const cur = acc.get(hit.path);
      if (cur) cur.score += add;
      else acc.set(hit.path, { hit, score: add });
    });
  }
  return [...acc.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((v) => ({ ...v.hit, score: Math.round(v.score * 1000) / 1000 }));
}
