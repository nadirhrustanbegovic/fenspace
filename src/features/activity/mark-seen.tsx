"use client";

import { useEffect } from "react";
import { markActivitySeenAction } from "./actions";

/**
 * After Home has shown the activity, records that the student has seen it, so the "New"
 * markers disappear on the next visit (not while they're reading).
 */
export function MarkActivitySeen({ renderedAt }: { renderedAt: string }) {
  useEffect(() => {
    void markActivitySeenAction(renderedAt);
  }, [renderedAt]);
  return null;
}
