import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  metadataBase: new URL("http://localhost:3000"),
  title: "Hippo — your notes, recalled",
  description:
    "이미 풀었던 걸 다시 찾아주는 동료. 내 Obsidian 노트를 검색해 출처와 함께 답합니다.",
  openGraph: {
    title: "Hippo",
    description:
      "your notes, recalled — BM25 + semantic search over your Obsidian vault",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
