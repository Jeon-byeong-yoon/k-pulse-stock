import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "K-Pulse | 국내 코스피·코스닥 Top 25 실시간 증시",
  description:
    "매일 국내 코스피·코스닥 상위 25개 종목 실시간 자동 갱신, 전날 미국 증시 현황 요약 및 이번주 주요 증시 이슈 브리핑",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0D1015",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="dark" suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="bg-[#F5F7FA] text-slate-900 dark:bg-[#0D1015] dark:text-slate-100 antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}
