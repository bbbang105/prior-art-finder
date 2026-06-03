import { NextResponse } from "next/server";
import fg from "fast-glob";
import path from "node:path";

export const runtime = "nodejs";

const EXCLUDE: RegExp[] = [
  /(^|\/)Daily\//,
  /(^|\/)\d{2}\.\d{2}\.\d{2}\.md$/,
  /_index\.md$/,
  /_schema\.md$/,
  /_log\.md$/,
  /^98\.Assets\//,
  /(^|\/)Templates\//,
  /my-claude-feedback/,
];

// Most-recently-modified vault notes (for the empty-state suggestions).
export async function GET() {
  const vaultPath = process.env.VAULT_PATH;
  if (!vaultPath) return NextResponse.json({ notes: [] });
  try {
    const entries = fg.sync("**/*.md", {
      cwd: vaultPath,
      stats: true,
      suppressErrors: true,
    });
    const notes = entries
      .filter((e) => !EXCLUDE.some((re) => re.test(e.path)))
      .sort((a, b) => (b.stats?.mtimeMs ?? 0) - (a.stats?.mtimeMs ?? 0))
      .slice(0, 8)
      .map((e) => ({
        title: path.basename(e.path, ".md"),
        url: `obsidian://open?path=${encodeURIComponent(path.join(vaultPath, e.path))}`,
      }));
    return NextResponse.json({ notes });
  } catch {
    return NextResponse.json({ notes: [] });
  }
}
