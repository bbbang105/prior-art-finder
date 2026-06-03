import "./globals.css";
import "highlight.js/styles/github-dark.css";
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

// Apply the saved theme before paint (no flash).
const themeScript = `try{var t=localStorage.getItem('hippo-theme');if(t==='dark'||t==='light')document.documentElement.classList.add(t)}catch(e){}`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
