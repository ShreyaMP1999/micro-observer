import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useCallback } from "react";
import { usePolling } from "../usePolling";
import { useApi } from "../useApi";

afterEach(() => vi.useRealTimers());

it("waits for a slow request before scheduling another and stops on unmount", async () => {
  vi.useFakeTimers();
  let finish!: () => void;
  const callback = vi.fn((_signal: AbortSignal) => new Promise<void>(resolve => { finish = resolve; }));
  const { unmount } = renderHook(() => usePolling(callback, 100));
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(callback).toHaveBeenCalledTimes(1);
  await act(async () => { finish(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  expect(callback).toHaveBeenCalledTimes(2);
  const signal = callback.mock.calls[0][0] as AbortSignal;
  unmount();
  expect(signal.aborted).toBe(true);
  await act(async () => { finish(); await vi.advanceTimersByTimeAsync(1000); });
  expect(callback).toHaveBeenCalledTimes(2);
});

it("ignores an old route response and an obsolete refetch", async () => {
  let resolveOld!: (value: string) => void;
  const oldRequest = new Promise<string>(resolve => { resolveOld = resolve; });
  const { result, rerender } = renderHook(({ id }) => {
    const loader = useCallback(() => id === "old" ? oldRequest : Promise.resolve("new"), [id]);
    return useApi(loader, 10000);
  }, { initialProps: { id: "old" } });
  const oldRefetch = result.current.refetch;
  await act(async () => { rerender({ id: "new" }); });
  expect(result.current.data).toBe("new");
  await act(async () => { resolveOld("old"); await oldRefetch(); });
  expect(result.current.data).toBe("new");
});

it("keeps successful data on refresh failure and recovers", async () => {
  const loader = vi.fn<() => Promise<string>>().mockResolvedValueOnce("healthy")
    .mockRejectedValueOnce(new Error("Offline")).mockResolvedValue("recovered");
  const { result } = renderHook(() => useApi(loader, 10000));
  await act(async () => {});
  expect(result.current.data).toBe("healthy");
  await act(async () => { await result.current.refetch(); });
  expect(result.current.data).toBe("healthy");
  expect(result.current.error?.message).toBe("Offline");
  await act(async () => { await result.current.refetch(); });
  expect(result.current.data).toBe("recovered");
  expect(result.current.error).toBeNull();
});
