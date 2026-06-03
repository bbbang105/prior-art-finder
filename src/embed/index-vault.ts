import { loadVault } from "../core/loadVault.js";
import { embed, toVectorLiteral } from "./ollama.js";
import { noteHash } from "./hash.js";
import { db } from "../db.js";

// Incrementally embed the vault into pgvector.
//   pnpm run embed            → only new/changed notes (+ prune deleted)
//   pnpm run embed --force    → re-embed everything
async function main() {
  const vaultPath = process.env.VAULT_PATH;
  if (!vaultPath) throw new Error("VAULT_PATH is not set");
  const force = process.argv.includes("--force");

  const docs = loadVault(vaultPath);
  const pool = db();
  await pool.query(`ALTER TABLE notes ADD COLUMN IF NOT EXISTS content_hash text`);

  const { rows } = await pool.query<{ path: string; content_hash: string | null }>(
    `SELECT path, content_hash FROM notes`,
  );
  const existing = new Map(rows.map((r) => [r.path, r.content_hash]));

  console.log(`vault: ${docs.length} notes · db: ${existing.size} rows${force ? " · FORCE" : ""}`);
  const t0 = Date.now();
  let embedded = 0;
  let skipped = 0;

  for (const d of docs) {
    const hash = noteHash(d.title, d.body);
    if (!force && existing.get(d.path) === hash) {
      skipped++;
      continue;
    }
    const text = `${d.title}\n\n${d.body}`.slice(0, 6000);
    const vec = toVectorLiteral(await embed(text));
    await pool.query(
      `INSERT INTO notes (path, title, domain, kind, body, embedding, content_hash)
       VALUES ($1, $2, $3, $4, $5, $6::vector, $7)
       ON CONFLICT (path) DO UPDATE
         SET title = $2, domain = $3, kind = $4, body = $5, embedding = $6::vector, content_hash = $7`,
      [d.path, d.title, d.domain, d.kind, d.body, vec, hash],
    );
    embedded++;
    if (embedded % 100 === 0) {
      console.log(`  +${embedded} embedded (${Math.round((Date.now() - t0) / 1000)}s)`);
    }
  }

  // Prune notes that no longer exist in the vault.
  const del = await pool.query(`DELETE FROM notes WHERE NOT (path = ANY($1::text[]))`, [
    docs.map((d) => d.path),
  ]);

  console.log(
    `done: ${embedded} embedded, ${skipped} unchanged, ${del.rowCount ?? 0} pruned (${Math.round((Date.now() - t0) / 1000)}s)`,
  );
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
