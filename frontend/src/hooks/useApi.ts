import { useCallback, useEffect, useRef, useState } from "react";
import { usePolling } from "./usePolling";

/** Keep the last successful result and ignore obsolete or unmounted requests. */
export function useApi<T>(loader: () => Promise<T>, intervalMs = 5000) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const latestLoader = useRef(loader);
  latestLoader.current = loader;
  const generation = useRef(0);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    setData(null);
    setLoading(true);
    setError(null);
    return () => {
      mounted.current = false;
      generation.current += 1;
    };
  }, [loader]);

  const refetch = useCallback(async (signal?: AbortSignal) => {
    if (loader !== latestLoader.current) return;
    const current = ++generation.current;
    const active = () => mounted.current && loader === latestLoader.current && current === generation.current && !signal?.aborted;
    try {
      const result = await loader();
      if (active()) {
        setData(result);
        setError(null);
      }
    } catch (cause) {
      if (active()) setError(cause instanceof Error ? cause : new Error("Request failed"));
    } finally {
      if (active()) setLoading(false);
    }
  }, [loader]);

  usePolling(refetch, intervalMs);
  return { data, loading, error, refetch };
}
