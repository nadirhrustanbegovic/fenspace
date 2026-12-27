import { useEffect, useState } from "react";
import { getJson } from "../api.ts";
import type { ProgramGroup } from "../types.ts";

type ProgramsState =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "success"; groups: ProgramGroup[] };

/** Study programs grouped by faculty, for the registration form. */
export function usePrograms(): ProgramsState {
  const [state, setState] = useState<ProgramsState>({ status: "loading" });

  useEffect(() => {
    let ignore = false;
    async function load() {
      const result = await getJson<{ groups: ProgramGroup[] }>("/api/programs");
      if (ignore) {
        return;
      }
      if (result.ok) {
        setState({ status: "success", groups: result.data.groups });
      } else {
        setState({ status: "error", error: result.error });
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  return state;
}
