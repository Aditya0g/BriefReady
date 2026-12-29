import React, { Suspense } from "react";
import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";
import { GlassNavbar } from "@/components/nav/GlassNavbar";

export const metadata: Metadata = {
  title: "BriefReady — Clear project briefs, without guessing",
  description:
    "Turn vague client messages into grounded, editable project briefs backed by verbatim quotes and honest open questions.",
};

const themeInitScript = `
(function() {
  try {
    var raw = localStorage.getItem('briefready_settings');
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && (parsed.theme === 'dark' || parsed.theme === 'light')) {
        document.documentElement.setAttribute('data-theme', parsed.theme);
      }
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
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
                <div className="mx-auto max-w-[1240px] h-[52px] px-4 sm:px-6" />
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
