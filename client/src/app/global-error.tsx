/* Last-resort boundary: replaces the root layout when it throws, so there is no
   i18n provider, theme or design-system CSS here — plain markup only. */
"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 40 }}>
        <h1>DevDigest failed to load</h1>
        <p>An unexpected error broke the app shell.</p>
        <button type="button" onClick={() => reset()}>
          Try again
        </button>
      </body>
    </html>
  );
}
