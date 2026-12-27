// Shared types for data the frontend gets from the backend (R3 21).

export type Theme = "light" | "dark";

/** GET /api/public-config */
export type PublicConfig = {
  allowedEmailDomains: string[];
  devTools: boolean;
};

export type Role = "student" | "moderator" | "admin";

/** The signed-in student (GET /api/auth/me). The email is only ever shown to its owner. */
export type Viewer = {
  publicId: string;
  displayName: string;
  email: string;
  programId: number;
  programName: string;
  yearOfStudy: number | null;
  role: Role;
  roleLabel: string;
  canModerate: boolean;
  isAdmin: boolean;
};

/** GET /api/programs */
export type ProgramGroup = {
  facultyId: number;
  facultyName: string;
  programs: { id: number; name: string }[];
};

/** GET /api/dev/mailbox (development only) */
export type MailboxMessage = {
  id: number;
  to: string;
  subject: string;
  text: string;
  link: string | null;
  sentAt: string;
};

/** Error messages for single form fields, by field name. */
export type FieldErrors = Record<string, string>;

// ---------- Reporting and hiding (phase 6) ----------

/**
 * On every note, question, answer and reply. Students can report other people's posts once
 * (reported: they already did); moderators hide them instead (D-51).
 */
export type SafetyFlags = {
  canReport: boolean;
  reported: boolean;
  canHide: boolean;
};

export type ContentType = "note" | "question" | "answer" | "reply";

export type ReportReason = "inaccurate" | "inappropriate" | "copyright" | "sensitive" | "other";

// ---------- Courses and study notes ----------

/** One course in the directory (GET /api/courses). */
export type CourseEntry = {
  id: number;
  code: string;
  title: string;
  programIds: number[];
  /** The newest semester the course has, such as "Fall 2026/27". */
  latestSemester: string | null;
  noteCount: number;
  following: boolean;
};

export type SemesterStatus = "current" | "past" | "upcoming";

/** A course in one semester. */
export type OfferingOption = {
  id: number;
  label: string;
  status: SemesterStatus;
  instructorNames: string[];
  weekCount: number;
};

/** A course with its semesters (GET /api/courses/:courseId). */
export type CourseContext = {
  /** following: whether the signed-in student follows the course. */
  course: { id: number; code: string; title: string; following: boolean };
  /** Newest first. */
  offerings: OfferingOption[];
  /** The semester shown: the requested one, or the one running today. */
  selected: OfferingOption | null;
};

export type NoteView = SafetyFlags & {
  id: number;
  weekNumber: number;
  title: string;
  description: string | null;
  authorName: string;
  /** The author's public profile ID; null when there is no profile to open. */
  authorProfileId: string | null;
  createdAt: string;
  fileName: string;
  sizeBytes: number;
  voteCount: number;
  viewerHasVoted: boolean;
  isOwn: boolean;
  canVote: boolean;
};

export type WeekOverview = {
  weekNumber: number;
  submissionCount: number;
  topNote: NoteView | null;
};

/** GET /api/courses/:courseId/notes */
export type CourseNotes = CourseContext & { weeks: WeekOverview[] };

/** GET /api/courses/:courseId/notes/weeks/:week */
export type WeekNotes = CourseContext & { week: { weekNumber: number; notes: NoteView[] } };

/** POST /api/uploads */
export type UploadedFile = { id: number; fileName: string; sizeBytes: number };

// ---------- Course overview and difficulty ----------

/** "official": checked against the syllabus. "student": what students report. */
export type OverviewSource = "official" | "student";

export type OverviewSection =
  | {
      kind: "assessment";
      source: OverviewSource;
      sourceNote: string;
      items: { component: string; weightPercent: number }[];
    }
  | { kind: "attendance" | "advice"; source: OverviewSource; sourceNote: string; text: string }
  | { kind: "resources"; source: OverviewSource; sourceNote: string; items: string[] };

export type CourseOverview = {
  offeringId: number;
  sections: OverviewSection[];
  updatedAt: string;
};

/** Averages are only shown once enough students have rated. */
export type RatingSummary =
  { status: "available"; average: number; count: number } | { status: "insufficient" };

export type DifficultyRow = {
  offeringId: number;
  periodLabel: string;
  periodStatus: SemesterStatus;
  instructorName: string;
  summary: RatingSummary;
  /** The viewer's own rating, shown only to them. */
  yourScore: number | null;
  canRate: boolean;
};

export type Difficulty = {
  overall: RatingSummary;
  rows: DifficultyRow[];
  threshold: number;
};

/** GET /api/courses/:courseId/overview */
export type CourseOverviewPage = CourseContext & {
  overview: CourseOverview | null;
  difficulty: Difficulty;
};

// ---------- Course Q&A ----------

export type ReplyView = SafetyFlags & {
  id: number;
  body: string;
  authorName: string;
  authorProfileId: string | null;
  createdAt: string;
  edited: boolean;
  voteCount: number;
  viewerHasVoted: boolean;
  canVote: boolean;
  isOwn: boolean;
};

export type AnswerView = SafetyFlags & {
  id: number;
  /** Null when the author removed the answer but replies to it remain. */
  body: string | null;
  removed: boolean;
  authorName: string | null;
  authorProfileId: string | null;
  createdAt: string;
  edited: boolean;
  /** The semester the advice is based on. */
  periodLabel: string | null;
  voteCount: number;
  viewerHasVoted: boolean;
  canVote: boolean;
  isOwn: boolean;
  /** Chosen by the asker. */
  isAccepted: boolean;
  /** The most upvoted of several answers. */
  isTopVoted: boolean;
  canReply: boolean;
  replyCount: number;
  replies: ReplyView[];
};

export type QuestionKind = "faq" | "discussion";

export type QuestionView = SafetyFlags & {
  id: number;
  kind: QuestionKind;
  title: string;
  details: string | null;
  /** Null for FAQ entries written by the moderators. */
  authorName: string | null;
  authorProfileId: string | null;
  createdAt: string;
  edited: boolean;
  periodLabel: string | null;
  voteCount: number;
  viewerHasVoted: boolean;
  canVote: boolean;
  isOwn: boolean;
  canEdit: boolean;
  canRemove: boolean;
  canAccept: boolean;
  canPromote: boolean;
  canLock: boolean;
  canAnswer: boolean;
  locked: boolean;
  resolved: boolean;
  promoted: boolean;
  answerCount: number;
};

/** GET /api/questions/:questionId */
export type ThreadView = {
  course: { id: number; code: string; title: string };
  defaultOfferingId: number | null;
  question: QuestionView;
  /** Accepted answer first, then by votes. */
  answers: AnswerView[];
  semesterOptions: { id: number; label: string }[];
};

export type FaqEntry = {
  id: number;
  title: string;
  details: string | null;
  askedBy: string | null;
  askedByProfileId: string | null;
  locked: boolean;
  canAnswer: boolean;
  /** Most upvoted first. */
  answers: AnswerView[];
};

/** GET /api/courses/:courseId/faq */
export type CourseFaq = CourseContext & { faq: FaqEntry[]; canManage: boolean };

export type DiscussionSort = "latest" | "popular" | "unanswered";

export type DiscussionSummary = {
  id: number;
  title: string;
  excerpt: string | null;
  authorName: string;
  authorProfileId: string | null;
  createdAt: string;
  periodLabel: string | null;
  voteCount: number;
  answerCount: number;
  resolved: boolean;
  locked: boolean;
};

/** GET /api/courses/:courseId/discussion */
export type CourseDiscussion = CourseContext & {
  discussion: {
    sort: DiscussionSort;
    items: DiscussionSummary[];
    page: number;
    pageCount: number;
    total: number;
  };
};

// ---------- Home, Top Contributors, profiles and search (phase 5) ----------

/** Where a post is shown; paths.ts turns it into a page address. */
export type ContentTarget =
  | { type: "course"; courseId: number }
  | { type: "note"; courseId: number; offeringId: number; weekNumber: number; noteId: number }
  | { type: "question"; questionId: number; answerId: number | null };

export type ActivityKind =
  "note" | "question" | "answer" | "answer_to_question" | "reply_to_answer" | "answer_accepted";

export type ActivityItem = {
  key: string;
  kind: ActivityKind;
  actorName: string;
  actorProfileId: string | null;
  subject: string;
  courseCode: string;
  at: string;
  isNew: boolean;
  target: ContentTarget;
};

/** GET /api/home */
export type HomeView = {
  courses: CourseEntry[];
  recent: ActivityItem[];
  forYou: ActivityItem[];
  computedAt: string;
};

export type LeaderboardPeriod = "semester" | "all";

export type ContributionCounts = {
  notes: number;
  questions: number;
  answers: number;
  replies: number;
  upvotesReceived: number;
  acceptedAnswers: number;
};

export type ContributorEntry = ContributionCounts & {
  rank: number;
  name: string;
  profileId: string;
  programName: string | null;
  points: number;
  isViewer: boolean;
};

export type PointValues = {
  note: number;
  answer: number;
  question: number;
  reply: number;
  upvote: number;
  acceptedAnswer: number;
};

/** GET /api/contributors */
export type Leaderboard = {
  period: LeaderboardPeriod;
  periodLabel: string | null;
  entries: ContributorEntry[];
  viewerEntry: ContributorEntry | null;
  contributorCount: number;
  pointValues: PointValues;
};

export type Standing = {
  semester: { rank: number; points: number; periodLabel: string | null } | null;
  allTime: { rank: number; points: number } | null;
  totals: ContributionCounts;
};

export type ProfileItem = {
  id: number;
  title: string;
  excerpt: string | null;
  courseCode: string;
  createdAt: string;
  target: ContentTarget;
};

/** GET /api/people/:profileId */
export type ProfileView = {
  profileId: string;
  displayName: string;
  programName: string | null;
  yearOfStudy: number | null;
  isViewer: boolean;
  standing: Standing;
  notes: ProfileItem[];
  questions: ProfileItem[];
  answers: ProfileItem[];
};

/** A post of the viewer's that a moderator hid, with the moderator's reason. */
export type HiddenPost = {
  key: string;
  type: ContentType;
  typeLabel: string;
  title: string;
  courseCode: string;
  hiddenAt: string;
  reason: string;
};

/** GET /api/profile: the signed-in student's own profile. */
export type OwnProfile = ProfileView & {
  email: string;
  roleLabel: string;
  programId: number;
  followedCourses: CourseEntry[];
  /** Only the author sees these (D-51). */
  hiddenPosts: HiddenPost[];
};

export type SearchResult = {
  id: number;
  title: string;
  excerpt: string | null;
  context: string;
  target: ContentTarget;
};

/** GET /api/search?q= */
export type SearchView = {
  query: string;
  searched: boolean;
  courses: SearchResult[];
  notes: SearchResult[];
  questions: SearchResult[];
  answers: SearchResult[];
};

// ---------- Moderation and admin (phase 6) ----------

/** GET /api/admin/summary: which admin areas the viewer can open. */
export type AdminSummary = {
  openReportCount: number;
  areas: { moderation: boolean; faq: boolean; users: boolean; catalog: boolean; audit: boolean };
};

/** A post as the moderation queue shows it. */
export type ContentPreview = {
  type: ContentType;
  id: number;
  typeLabel: string;
  title: string;
  text: string | null;
  authorName: string;
  authorProfileId: string | null;
  courseCode: string;
  /** Where the post appears; null while students can't see it. */
  location: ContentTarget | null;
  /** Notes: the file, which moderators can open even while the note is hidden. */
  fileUrl: string | null;
  visibility: string;
  locked: boolean;
};

/** One report; the reporter is never shown. */
export type ReportSummary = {
  id: number;
  reasonLabel: string;
  details: string | null;
  createdAt: string;
};

export type OpenQueueItem = { key: string; preview: ContentPreview; reports: ReportSummary[] };

export type HiddenQueueItem = {
  key: string;
  preview: ContentPreview;
  hiddenAt: string;
  reason: string | null;
  hiddenByName: string | null;
};

export type ClosedReport = {
  id: number;
  preview: ContentPreview | null;
  reasonLabel: string;
  details: string | null;
  status: "resolved" | "dismissed";
  resolvedAt: string | null;
  resolvedByName: string | null;
};

/** GET /api/moderation */
export type ModerationQueue = {
  open: OpenQueueItem[];
  hidden: HiddenQueueItem[];
  closed: ClosedReport[];
  openReportCount: number;
  hiddenCount: number;
};

export type AccountStatus = "active" | "suspended";

export type AccountAdminView = {
  profileId: string;
  displayName: string;
  email: string;
  programName: string | null;
  role: Role;
  roleLabel: string;
  status: AccountStatus;
  isSelf: boolean;
  /** False for the admin themselves and for other admins (server command only). */
  canManage: boolean;
};

/** GET /api/admin/accounts?q= */
export type AccountSearch = {
  query: string;
  searched: boolean;
  accounts: AccountAdminView[];
  more: boolean;
};

export type AuditEntry = {
  id: number;
  action: string;
  actionLabel: string;
  actorName: string;
  targetLabel: string;
  reason: string | null;
  details: string | null;
  createdAt: string;
};

/** GET /api/admin/audit?page= */
export type AuditPage = {
  entries: AuditEntry[];
  page: number;
  pageCount: number;
  total: number;
};

export type SemesterAdminView = {
  id: number;
  label: string;
  startsOn: string;
  endsOn: string;
  weekCount: number;
  status: SemesterStatus;
};

export type OfferingAdminView = {
  id: number;
  periodId: number;
  periodLabel: string;
  professorId: number | null;
  professorName: string | null;
  hasOverview: boolean;
};

/** GET /api/admin/catalog/courses/:courseId */
export type CourseAdminView = {
  course: { id: number; code: string; title: string };
  offerings: OfferingAdminView[];
  availableSemesters: { id: number; label: string }[];
  professors: { id: number; name: string }[];
};

export type OverviewKind = "assessment" | "attendance" | "resources" | "advice";

/** One text box per overview section, with where the information comes from. */
export type OverviewSectionForm = {
  content: string;
  source: OverviewSource;
  sourceNote: string;
};

export type OverviewForm = Record<OverviewKind, OverviewSectionForm>;

/** GET /api/admin/catalog/offerings/:offeringId/overview */
export type OverviewEditor = {
  course: { id: number; code: string; title: string };
  offeringId: number;
  periodLabel: string;
  form: OverviewForm;
  updatedAt: string | null;
};
