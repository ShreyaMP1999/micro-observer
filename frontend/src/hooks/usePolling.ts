import { useEffect } from "react";

/** Poll after each request finishes, never overlapping a slow response. */
export function usePolling(
  callback: (signal: AbortSignal) => void | Promise<void>,
  intervalMs: number
) {
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      try {
        await callback(controller.signal);
      } catch (error) {
        if (!controller.signal.aborted) console.error("Polling request failed", error);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(tick, intervalMs);
      }
    }
    void tick();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [callback, intervalMs]);
}
