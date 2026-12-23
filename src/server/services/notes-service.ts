import "server-only";
import { avatarAnimalFor, type AvatarAnimal } from "@/domain/avatars";
import { randomUUID } from "node:crypto";
import * as z from "zod";
import type { CourseWeek } from "@/domain/catalog";
import {
  claimsToBePdf,
  formatFileSize,
  looksLikePdf,
  MAX_NOTE_FILE_BYTES,
  NOTE_FILE_CONTENT_TYPE,
  sanitizeFileName,
} from "@/domain/files";
import type { Viewer } from "@/domain/identity";
import { noteDetailsSchema, noteUploadSchema, type Note } from "@/domain/notes";
import { can } from "@/domain/permissions";
import { sortItems, type SortOrder } from "@/domain/ranking";
import { err, ok, type Result } from "@/domain/result";
import type { Clock } from "@/server/clock";
import type {
  AccountRepository,
  CatalogRepository,
  FileStorage,
  NoteRepository,
  ReportRepository,
  VoteRepository,
} from "@/server/ports";
import type { RateLimiter } from "@/server/rate-limit";

/** What the UI needs to show a note. Never includes the author's email or storage key. */
export interface NoteView {
  id: string;
  title: string;
  description: string | null;
  authorName: string;
  /** Null when the author's account no longer exists. */
  authorAnimal: AvatarAnimal | null;
  /** Public profile ID; null for deleted or suspended accounts. */
  authorProfileId: string | null;
  createdAt: Date;
  fileName: string;
  sizeBytes: number;
  voteCount: number;
  viewerHasVoted: boolean;
  isOwn: boolean;
  canVote: boolean;
  /** Students can report other people's notes; moderators hide them instead. */
  canReport: boolean;
  viewerReported: boolean;
  canModerate: boolean;
  previewUrl: string;
  downloadUrl: string;
}

export interface WeekOverview {
  weekNumber: number;
  topic: string | null;
  submissionCount: number;
  /** Highest-ranked visible note (votes, then newest, then ID), or null. */
  topNote: NoteView | null;
}

export interface NoteLocation {
  courseId: string;
  offeringId: string;
  weekNumber: number;
}

export type NoteFailure =
  | { kind: "validation"; fieldErrors: Record<string, string[] | undefined> }
  | { kind: "not_found" }
  | { kind: "forbidden" }
  | { kind: "rate_limited"; retryAfterSeconds: number };

export type VoteFailure = "not_found" | "own_note" | "forbidden";

/** A file from a multipart upload; bytes are read only after the cheap checks pass. */
export interface IncomingFile {
  name: string;
  type: string;
  size: number;
  read(): Promise<Uint8Array>;
}

export interface NotesServiceDeps {
  notes: NoteRepository;
  votes: VoteRepository;
  accounts: AccountRepository;
  catalog: CatalogRepository;
  storage: FileStorage;
  reports: ReportRepository;
  clock: Clock;
  uploadLimiter: RateLimiter;
}

/**
 * Weekly study notes: ranking, submissions, uploads, votes and the author's own edits.
 * All rules are enforced here, whatever the UI shows.
 */
export class NotesService {
  constructor(private readonly deps: NotesServiceDeps) {}

  async getWeeklyOverview(viewer: Viewer, offeringId: string): Promise<WeekOverview[] | null> {
    if (!(await this.deps.catalog.getOffering(offeringId))) return null;
    const [weeks, notes] = await Promise.all([
      this.deps.catalog.listWeeks(offeringId),
      this.deps.notes.listVisibleByOffering(offeringId),
    ]);
    const views = await this.toViews(viewer, notes);
    const byWeek = new Map<string, NoteView[]>();
    notes.forEach((note, index) => {
      const view = views[index];
      if (view) byWeek.set(note.weekId, [...(byWeek.get(note.weekId) ?? []), view]);
    });

    return weeks.map((week) => {
      const ranked = sortItems(byWeek.get(week.id) ?? [], "top");
      return {
        weekNumber: week.weekNumber,
        topic: week.topic,
        submissionCount: ranked.length,
        topNote: ranked[0] ?? null,
      };
    });
  }

  async getWeekSubmissions(
    viewer: Viewer,
    offeringId: string,
    weekNumber: number,
    sort: SortOrder,
  ): Promise<{ week: CourseWeek; notes: NoteView[] } | null> {
    const week = await this.findWeek(offeringId, weekNumber);
    if (!week) return null;
    const notes = await this.deps.notes.listVisibleByWeek(week.id);
    return { week, notes: sortItems(await this.toViews(viewer, notes), sort) };
  }

  async upload(
    viewer: Viewer,
    input: unknown,
    file: IncomingFile | null,
  ): Promise<Result<NoteLocation & { noteId: string }, NoteFailure>> {
    if (!can(viewer.role, "content:create")) return err({ kind: "forbidden" });

    const parsed = noteUploadSchema.safeParse(input);
    const fieldErrors: Record<string, string[] | undefined> = parsed.success
      ? {}
      : { ...z.flattenError(parsed.error).fieldErrors };
    const fileError = checkFileMetadata(file);
    if (fileError) fieldErrors.file = [fileError];
    if (!parsed.success || fileError || !file) return err({ kind: "validation", fieldErrors });

    const { offeringId, weekNumber, title, description } = parsed.data;
    const offering = await this.deps.catalog.getOffering(offeringId);
    const week = offering ? await this.findWeek(offering.id, weekNumber) : null;
    if (!offering || !week) {
      return err({
        kind: "validation",
        fieldErrors: { weekNumber: ["Choose a week from the list."] },
      });
    }

    const bytes = await file.read();
    if (bytes.length !== file.size || bytes.length > MAX_NOTE_FILE_BYTES) {
      return err({ kind: "validation", fieldErrors: { file: [tooLargeMessage()] } });
    }
    if (!looksLikePdf(bytes)) {
      return err({
        kind: "validation",
        fieldErrors: { file: ["This file doesn't look like a valid PDF."] },
      });
    }

    const decision = this.deps.uploadLimiter.consume(`upload:${viewer.id}`);
    if (!decision.allowed) {
      return err({
        kind: "rate_limited",
        retryAfterSeconds: Math.max(1, Math.ceil(decision.retryAfterMs / 1000)),
      });
    }

    const storageKey = `notes/${randomUUID()}.pdf`;
    await this.deps.storage.put(storageKey, { bytes, contentType: NOTE_FILE_CONTENT_TYPE });
    try {
      const note = await this.deps.notes.create({
        courseId: offering.courseId,
        offeringId: offering.id,
        weekId: week.id,
        authorId: viewer.id,
        title,
        description,
        file: {
          storageKey,
          fileName: sanitizeFileName(file.name, title),
          contentType: NOTE_FILE_CONTENT_TYPE,
          sizeBytes: bytes.length,
        },
        createdAt: this.deps.clock(),
      });
      return ok({
        noteId: note.id,
        courseId: offering.courseId,
        offeringId: offering.id,
        weekNumber,
      });
    } catch (error) {
      await this.deps.storage.delete(storageKey);
      throw error;
    }
  }

  /** Idempotent: sets the viewer's vote to `on`. Totals are always recomputed. */
  async setVote(
    viewer: Viewer,
    noteId: string,
    on: boolean,
  ): Promise<Result<{ voteCount: number; voted: boolean }, VoteFailure>> {
    if (!can(viewer.role, "content:vote")) return err("forbidden");
    const note = await this.deps.notes.getById(noteId);
    if (!note || note.visibility !== "visible") return err("not_found");
    if (note.authorId === viewer.id) return err("own_note");

    await this.deps.votes.setVote({
      targetType: "note",
      targetId: note.id,
      voterId: viewer.id,
      on,
      at: this.deps.clock(),
    });
    const [counts, voted] = await Promise.all([
      this.deps.votes.countVotes("note", [note.id]),
      this.deps.votes.listVotedTargets("note", viewer.id, [note.id]),
    ]);
    return ok({ voteCount: counts.get(note.id) ?? 0, voted: voted.has(note.id) });
  }

  /** Authors can change the title and description of their own visible notes. */
  async updateDetails(
    viewer: Viewer,
    noteId: string,
    input: unknown,
  ): Promise<Result<NoteLocation, NoteFailure>> {
    const note = await this.deps.notes.getById(noteId);
    if (!note || note.visibility !== "visible") return err({ kind: "not_found" });
    if (note.authorId !== viewer.id) return err({ kind: "forbidden" });

    const parsed = noteDetailsSchema.safeParse(input);
    if (!parsed.success) {
      return err({ kind: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors });
    }
    await this.deps.notes.updateDetails(note.id, { ...parsed.data, updatedAt: this.deps.clock() });
    return ok(await this.locate(note));
  }

  /**
   * Authors can remove their own notes. The note leaves every list and ranking, and its
   * file is deleted, so it can no longer be opened or downloaded.
   */
  async remove(
    viewer: Viewer,
    noteId: string,
  ): Promise<Result<NoteLocation, "not_found" | "forbidden">> {
    const note = await this.deps.notes.getById(noteId);
    if (!note || note.visibility === "removed") return err("not_found");
    if (note.authorId !== viewer.id) return err("forbidden");

    await this.deps.notes.setVisibility(note.id, "removed", this.deps.clock());
    await this.deps.storage.delete(note.file.storageKey);
    return ok(await this.locate(note));
  }

  /**
   * The file of a visible note, for a signed-in viewer. Moderators can also open notes they
   * hid, to review them; removed notes have no file any more.
   */
  async getFile(
    viewer: Viewer,
    noteId: string,
  ): Promise<{ bytes: Uint8Array; fileName: string; contentType: string } | null> {
    const note = await this.deps.notes.getById(noteId);
    const allowed =
      note?.visibility === "visible" ||
      (note?.visibility === "hidden" && can(viewer.role, "moderation:review"));
    if (!note || !allowed) return null;
    const object = await this.deps.storage.get(note.file.storageKey);
    if (!object) return null;
    return {
      bytes: object.bytes,
      fileName: note.file.fileName,
      contentType: NOTE_FILE_CONTENT_TYPE,
    };
  }

  private async findWeek(offeringId: string, weekNumber: number): Promise<CourseWeek | null> {
    const weeks = await this.deps.catalog.listWeeks(offeringId);
    return weeks.find((week) => week.weekNumber === weekNumber) ?? null;
  }

  private async locate(note: Note): Promise<NoteLocation> {
    const weeks = await this.deps.catalog.listWeeks(note.offeringId);
    return {
      courseId: note.courseId,
      offeringId: note.offeringId,
      weekNumber: weeks.find((week) => week.id === note.weekId)?.weekNumber ?? 1,
    };
  }

  private async toViews(viewer: Viewer, notes: Note[]): Promise<NoteView[]> {
    const ids = notes.map((note) => note.id);
    const [counts, voted, reported, authors] = await Promise.all([
      this.deps.votes.countVotes("note", ids),
      this.deps.votes.listVotedTargets("note", viewer.id, ids),
      this.deps.reports.listReportedTargets(viewer.id, "note", ids),
      this.deps.accounts.listByIds([...new Set(notes.map((note) => note.authorId))]),
    ]);
    const authorNames = new Map(authors.map((author) => [author.id, author.displayName]));
    const profileIds = new Map(
      authors
        .filter((author) => author.status === "active")
        .map((author) => [author.id, author.publicId]),
    );
    const viewerCanVote = can(viewer.role, "content:vote");
    const canModerate = can(viewer.role, "moderation:act");
    const canReport = can(viewer.role, "content:report") && !canModerate;

    return notes.map((note) => {
      const isOwn = note.authorId === viewer.id;
      return {
        id: note.id,
        title: note.title,
        description: note.description,
        authorName: authorNames.get(note.authorId) ?? "Former student",
        authorAnimal: authorNames.has(note.authorId) ? avatarAnimalFor(note.authorId) : null,
        authorProfileId: profileIds.get(note.authorId) ?? null,
        createdAt: note.createdAt,
        fileName: note.file.fileName,
        sizeBytes: note.file.sizeBytes,
        voteCount: counts.get(note.id) ?? 0,
        viewerHasVoted: voted.has(note.id),
        isOwn,
        canVote: viewerCanVote && !isOwn,
        canReport: canReport && !isOwn,
        viewerReported: reported.has(note.id),
        canModerate,
        previewUrl: `/api/notes/${encodeURIComponent(note.id)}/file`,
        downloadUrl: `/api/notes/${encodeURIComponent(note.id)}/file?download=1`,
      };
    });
  }
}

function tooLargeMessage(): string {
  return `The file is larger than ${formatFileSize(MAX_NOTE_FILE_BYTES)}.`;
}

function checkFileMetadata(file: IncomingFile | null): string | null {
  if (!file || (file.size === 0 && !file.name)) return "Choose a PDF file to upload.";
  if (file.size === 0) return "The file is empty.";
  if (file.size > MAX_NOTE_FILE_BYTES) return tooLargeMessage();
  if (!claimsToBePdf(file.name, file.type)) return "Only PDF files can be uploaded for now.";
  return null;
}
