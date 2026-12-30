"use client";

import { useState } from "react";
import PageError from "./error";
import { STORAGE_KEYS } from "../lib/storage/keys";

/**
 * The same page as `error.tsx`, for a failure in the header, footer or anything else
 * `layout.tsx` draws. It takes the layout's place, so it brings its own <html> and theme.
 */
const readTheme = (): "light" | "dark" => {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEYS.theme);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    /* No storage: the device setting picks. */
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

export default function GlobalError(props: { error: Error & { digest?: string }; reset: () => void }) {
  const [theme] = useState(readTheme);
  return (
    <html lang="en" className="font-sans" data-theme={theme} style={{ colorScheme: theme }} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <main id="main-content">
          <PageError {...props} />
        </main>
      </body>
    </html>
  );
}
