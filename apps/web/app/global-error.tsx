"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          fontFamily: "system-ui, sans-serif",
          background: "#F6F8F8",
          color: "#0B0F0E",
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          justifyContent: "center",
          padding: "1.5rem",
        }}
      >
        <div style={{ maxWidth: "28rem", textAlign: "center" }}>
          <h1 style={{ margin: 0, fontSize: "1.75rem", lineHeight: 1.2 }}>
            Something went wrong
          </h1>
          <p style={{ marginTop: "0.5rem", color: "#4B5563" }}>
            The app hit an unexpected error. Try again.
          </p>
          {error.digest && (
            <p style={{ fontSize: "0.75rem", color: "#6B7280" }}>
              Reference: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: "1.5rem",
              padding: "0.625rem 1rem",
              borderRadius: "12px",
              border: 0,
              background: "#00C8C9",
              color: "#0B0F0E",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}