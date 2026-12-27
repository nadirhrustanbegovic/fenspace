import { useEffect, useState } from "react";
import type { PublicConfig } from "../types.ts";

type PublicConfigState =
  { status: "loading" } | { status: "error" } | { status: "success"; config: PublicConfig };

/** Loads the public settings (such as the allowed email domains) from the API (R3 19-23). */
export function usePublicConfig(): PublicConfigState {
  const [state, setState] = useState<PublicConfigState>({ status: "loading" });

  useEffect(() => {
    // Ignores a late answer if the page was left before it arrived.
    let ignore = false;

    async function load() {
      try {
        const res = await fetch("/api/public-config");
        if (!res.ok) {
          throw new Error(`Request failed with status ${res.status}`);
        }
        const config: PublicConfig = await res.json();
        if (!ignore) {
          setState({ status: "success", config: config });
        }
      } catch (error) {
        if (!ignore) {
          setState({ status: "error" });
        }
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, []);

  return state;
}
