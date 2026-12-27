import { useEffect, useState } from "react";
import { getJson } from "../api.ts";

export type ApiData<T> =
  | { status: "loading" }
  | { status: "error"; error: string; httpStatus: number }
  | { status: "success"; data: T };

/**
 * Loads JSON from the API whenever the URL changes (R3 19-23), with loading, error and data
 * states. reload() loads it again, for example after a note was removed; the page keeps
 * showing the old data until the new data arrives. With keepShown, a new URL (such as the
 * next page of a list) also keeps the old data on screen until the new data is there.
 */
export function useApiData<T>(
  url: string,
  keepShown = false,
): { state: ApiData<T>; reload: () => void; updating: boolean } {
  // Remembers which URL the result belongs to, so a new URL shows "Loading…" at once.
  const [loaded, setLoaded] = useState<{ url: string; result: ApiData<T> }>({
    url: url,
    result: { status: "loading" },
  });
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    // Ignores a late answer if the URL changed or the page was left before it arrived.
    let ignore = false;
    async function load() {
      const result = await getJson<T>(url);
      if (ignore) {
        return;
      }
      if (result.ok) {
        setLoaded({ url: url, result: { status: "success", data: result.data } });
      } else {
        setLoaded({
          url: url,
          result: { status: "error", error: result.error, httpStatus: result.status },
        });
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [url, reloads]);

  const current = loaded.url === url;
  const keep = keepShown && loaded.result.status === "success";
  return {
    state: current || keep ? loaded.result : { status: "loading" },
    reload: () => {
      setReloads(reloads + 1);
    },
    updating: !current,
  };
}
