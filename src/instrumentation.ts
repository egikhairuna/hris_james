// Global server instrumentation
// Handles benign client-side aborts and connection resets (ECONNRESET) during streaming.
// Governing Rule: R-02 (no em dashes)

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    process.on("uncaughtException", (err: unknown) => {
      const error = err as { code?: string; message?: string; name?: string };
      if (
        error?.code === "ECONNRESET" ||
        error?.message === "aborted" ||
        error?.name === "AbortError"
      ) {
        // Benign client socket termination (e.g. browser refresh or tab close during SSE)
        return;
      }
      console.error("Uncaught Exception:", err);
    });

    process.on("unhandledRejection", (reason: unknown) => {
      const error = reason as { code?: string; message?: string; name?: string };
      if (
        error?.code === "ECONNRESET" ||
        error?.message === "aborted" ||
        error?.name === "AbortError"
      ) {
        // Benign client socket termination
        return;
      }
      console.error("Unhandled Rejection:", reason);
    });
  }
}
