import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";
import { GlassNavbar } from "@/components/nav/GlassNavbar";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "BriefReady — Clear project briefs, without guessing",
  description:
    "Turn vague client messages into grounded, editable project briefs backed by verbatim quotes and honest open questions.",
};

const themeInitScript = `
(function() {
  try {
    var theme = 'dark';
    var raw = localStorage.getItem('briefready_settings');
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && (parsed.theme === 'dark' || parsed.theme === 'light' || parsed.theme === 'system')) {
        theme = parsed.theme;
      }
    }
    if (theme === 'system') {
      theme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={inter.variable}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--label)]">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <AppProvider>
          <Suspense
            fallback={
              <header className="sticky top-0 z-40 glass-bar">
                <div className="mx-auto max-w-[1280px] h-[56px] px-3 sm:px-6" />
              </header>
            }
          >
            <GlassNavbar />
          </Suspense>
          <main id="main-content" className="flex-1 flex flex-col">
            {children}
          </main>
        </AppProvider>
      </body>
    </html>
  );
}
