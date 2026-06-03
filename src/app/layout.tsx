import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "기억 · Prior-Art Finder",
  description: "내가 이미 푼 것을 다시 찾는다 — 내 노트와 대화하기",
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
