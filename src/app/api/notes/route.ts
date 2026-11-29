import { formatFileSize, MAX_NOTE_FILE_BYTES } from "@/domain/files";
import { getViewer } from "@/server/auth/session";
import { services } from "@/server/container";
import { isSameOriginRequest, jsonResponse } from "@/server/http";
import type { IncomingFile } from "@/server/services/notes-service";

/** Room for the other multipart fields on top of the file itself. */
const MULTIPART_OVERHEAD_BYTES = 256 * 1024;

/**
 * Note upload. A Route Handler (not a Server Action) so the browser can report upload
 * progress. It bypasses the proxy (see proxy matcher): the proxy would buffer and cut
 * off bodies over 10 MB. Authentication, CSRF and validation all happen here.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: "This request was blocked for security reasons." }, 403);
  }
  const viewer = await getViewer();
  if (!viewer) return jsonResponse({ error: "Your session has ended. Please sign in again." }, 401);

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_NOTE_FILE_BYTES + MULTIPART_OVERHEAD_BYTES) {
    const message = `The file is larger than ${formatFileSize(MAX_NOTE_FILE_BYTES)}.`;
    return jsonResponse({ error: message, fieldErrors: { file: [message] } }, 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonResponse({ error: "The upload could not be read. Please try again." }, 400);
  }

  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const upload = form.get("file");
  const file: IncomingFile | null =
    upload instanceof File
      ? {
          name: upload.name,
          type: upload.type,
          size: upload.size,
          read: async () => new Uint8Array(await upload.arrayBuffer()),
        }
      : null;

  const { notes } = await services();
  const result = await notes.upload(
    viewer,
    {
      offeringId: text("offeringId"),
      weekNumber: text("weekNumber"),
      title: text("title"),
      description: text("description"),
      confirmRights: text("confirmRights"),
    },
    file,
  );

  if (!result.ok) {
    switch (result.error.kind) {
      case "validation":
        return jsonResponse(
          { error: "Please check the highlighted fields.", fieldErrors: result.error.fieldErrors },
          422,
        );
      case "rate_limited":
        return jsonResponse(
          {
            error: `You've uploaded a lot recently. Try again in ${Math.ceil(result.error.retryAfterSeconds / 60)} minutes.`,
          },
          429,
        );
      case "forbidden":
        return jsonResponse({ error: "Your account can't upload notes." }, 403);
      case "not_found":
        return jsonResponse({ error: "That course or week no longer exists." }, 404);
    }
  }

  const { noteId, courseId, offeringId, weekNumber } = result.value;
  const query = new URLSearchParams({ offering: offeringId, sort: "new", uploaded: "1" });
  return jsonResponse(
    {
      noteId,
      redirectTo: `/courses/${encodeURIComponent(courseId)}/notes/${weekNumber}?${query.toString()}`,
    },
    201,
  );
}
