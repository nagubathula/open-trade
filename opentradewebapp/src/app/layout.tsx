import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'OpenTrade — Supercharts & Market Analysis',
  description:
    'Open-source TradingView Supercharts web application built with Next.js, Lightweight Charts, technical indicators, interactive drawing tools, and paper trading.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="h-screen w-screen overflow-hidden bg-tv-bg text-tv-text antialiased">
        {children}
      </body>
    </html>
  );
}
