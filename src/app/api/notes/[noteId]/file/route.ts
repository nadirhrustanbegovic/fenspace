import type { NextRequest } from "next/server";
import { asciiFileName } from "@/domain/files";
import { getViewer } from "@/server/auth/session";
import { services } from "@/server/container";

/**
 * Serves a note's PDF to signed-in students only. Files are never publicly addressable;
 * hidden or removed notes return 404. `?download=1` forces a download.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ noteId: string }> },
): Promise<Response> {
  const viewer = await getViewer();
  if (!viewer) {
    return new Response("Sign in to FENSpace to open this file.", {
      status: 401,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const { noteId } = await params;
  const { notes } = await services();
  const file = await notes.getFile(viewer, noteId);
  if (!file) {
    return new Response("This file is not available.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const disposition =
    request.nextUrl.searchParams.get("download") === "1" ? "attachment" : "inline";
  return new Response(new Blob([file.bytes.slice().buffer], { type: "application/pdf" }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(file.bytes.length),
      "Content-Disposition": `${disposition}; filename="${asciiFileName(file.fileName)}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
