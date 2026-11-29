// One readable sentence for any request that failed (owner: Omar), instead of the browser's "Failed to fetch".
import { st } from "../twin3d/sceneLang";

/** True when the browser never reached the server (it is down, or the address is wrong). */
export const isNetworkError = (e: unknown) =>
  e instanceof TypeError || /failed to fetch|networkerror|load failed|network request failed/i.test(String((e as Error)?.message ?? e));

export function friendlyError(e: unknown): string {
  if (isNetworkError(e)) return st("The server is not reachable right now. Try again in a moment.", "الخادم غير متاح الحين. حاول بعد شوي.");
  const msg = e instanceof Error ? e.message : String(e);
  return msg || st("Something went wrong. Try again.", "صار خطأ. حاول مرة ثانية.");
}
