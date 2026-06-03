import { loadVault } from "../core/loadVault.js";
import { embed, toVectorLiteral } from "./ollama.js";
import { db } from "../db.js";

// Embed every vault note and upsert into pgvector.
// Run: pnpm run embed   (loads .env.local; needs VAULT_PATH + DATABASE_URL + Ollama)
async function main() {
  const vaultPath = process.env.VAULT_PATH;
  if (!vaultPath) throw new Error("VAULT_PATH is not set");

  const docs = loadVault(vaultPath);
  const pool = db();
  console.log(`embedding ${docs.length} notes (model ${process.env.EMBED_MODEL ?? "bge-m3"})...`);

  const t0 = Date.now();
  let n = 0;
  for (const d of docs) {
    const text = `${d.title}\n\n${d.body}`.slice(0, 6000);
    const vec = toVectorLiteral(await embed(text));
    await pool.query(
      `INSERT INTO notes (path, title, domain, kind, body, embedding)
       VALUES ($1, $2, $3, $4, $5, $6::vector)
       ON CONFLICT (path) DO UPDATE
         SET title = $2, domain = $3, kind = $4, body = $5, embedding = $6::vector`,
      [d.path, d.title, d.domain, d.kind, d.body, vec],
    );
    if (++n % 100 === 0) {
      console.log(`  ${n}/${docs.length} (${Math.round((Date.now() - t0) / 1000)}s)`);
    }
  }
  console.log(`done: ${n} notes embedded in ${Math.round((Date.now() - t0) / 1000)}s`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
