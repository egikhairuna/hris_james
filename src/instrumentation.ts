// Global server instrumentation
// In development only, ignores benign client-side aborts (ECONNRESET) during SSE streaming.
// In production, uncaught exceptions are never swallowed so Docker restart policies recover cleanly.
// Governing Rule: R-02 (no em dashes)

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV !== "production") {
    process.on("uncaughtException", (err: unknown) => {
      const error = err as { code?: string; message?: string; name?: string };
      if (
        error?.code === "ECONNRESET" ||
        error?.message === "aborted" ||
        error?.name === "AbortError"
      ) {
        return;
      }
      throw err;
    });
  }
}
