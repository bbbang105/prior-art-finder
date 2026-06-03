import { createHash } from "node:crypto";

/** Stable content hash for a note — used to skip unchanged notes on re-embed. */
export function noteHash(title: string, body: string): string {
  return createHash("sha256").update(`${title}\n${body}`).digest("hex");
}
