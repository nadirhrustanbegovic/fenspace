import { useEffect } from "react";

/** Sets the browser tab title: "Page · FENSpace", or just the given text when it is complete. */
export function usePageTitle(title: string, complete?: boolean) {
  useEffect(() => {
    document.title = complete ? title : `${title} · FENSpace`;
  }, [title, complete]);
}
