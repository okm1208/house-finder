import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "House Finder — 예산으로 찾는 우리 동네",
  description:
    "매매 예산을 입력하면 진입 가능한 수도권 동네를 가성비·교통·인프라로 점수화해 장단점까지 보여줍니다.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css"
        />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
