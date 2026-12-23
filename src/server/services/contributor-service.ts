import "server-only";
import { avatarAnimalFor, type AvatarAnimal } from "@/domain/avatars";
import {
  LEADERBOARD_SIZE,
  leaderboardPeriod,
  periodRange,
  rankContributions,
  type ContributionTotals,
  type LeaderboardPeriod,
  type RankedContribution,
} from "@/domain/contributors";
import type { Account, UserId, Viewer } from "@/domain/identity";
import type { Clock } from "@/server/clock";
import type { AccountRepository, CatalogRepository, ContributionRepository } from "@/server/ports";

/** One leaderboard row. Public data only: display name and program, never the email. */
export interface ContributorView {
  rank: number;
  displayName: string;
  /** Public profile ID, for linking to the student's profile. */
  profileId: string | null;
  programName: string | null;
  animal: AvatarAnimal;
  points: number;
  notes: number;
  questions: number;
  answers: number;
  replies: number;
  upvotesReceived: number;
  acceptedAnswers: number;
  isViewer: boolean;
}

/** Where one student stands, for their profile. Null where they have no points. */
export interface ContributorStanding {
  semester: { rank: number; points: number; periodLabel: string | null } | null;
  allTime: { rank: number; points: number } | null;
  /** All-time counts, also for students without a rank. */
  totals: {
    notes: number;
    questions: number;
    answers: number;
    replies: number;
    upvotesReceived: number;
    acceptedAnswers: number;
  };
}

export interface LeaderboardView {
  period: LeaderboardPeriod;
  /** e.g. "Fall 2026/27"; null for all time, or when no semester has started yet. */
  periodLabel: string | null;
  /** Ranked, at most {@link LEADERBOARD_SIZE}. The first three form the podium. */
  entries: ContributorView[];
  /** The viewer's own row, also when they rank below the list; null with no points. */
  viewerEntry: ContributorView | null;
  /** Everyone with at least one point in the period. */
  contributorCount: number;
}

interface RankedSnapshot {
  periodLabel: string | null;
  ranked: RankedContribution[];
  accounts: Map<UserId, Account>;
  programNames: Map<string, string>;
  expiresAt: number;
}

export interface ContributorServiceDeps {
  contributions: ContributionRepository;
  accounts: AccountRepository;
  catalog: CatalogRepository;
  clock: Clock;
  /** How long a computed ranking is reused. 0 disables caching (tests). */
  cacheTtlMs: number;
}

/** Top Contributors (D-39): who has helped other students most. */
export class ContributorService {
  private readonly cache = new Map<LeaderboardPeriod, RankedSnapshot>();

  constructor(private readonly deps: ContributorServiceDeps) {}

  async getLeaderboard(viewer: Viewer, period: LeaderboardPeriod): Promise<LeaderboardView> {
    const snapshot = await this.snapshot(period);
    const toView = (item: RankedContribution): ContributorView => {
      const account = snapshot.accounts.get(item.userId);
      return {
        rank: item.rank,
        displayName: account?.displayName ?? "Student",
        profileId: account?.publicId ?? null,
        programName: account ? (snapshot.programNames.get(account.programId) ?? null) : null,
        animal: avatarAnimalFor(item.userId),
        points: item.points,
        notes: item.notes,
        questions: item.questions,
        answers: item.answers,
        replies: item.replies,
        upvotesReceived: item.upvotesReceived,
        acceptedAnswers: item.acceptedAnswers,
        isViewer: item.userId === viewer.id,
      };
    };
    const own = snapshot.ranked.find((item) => item.userId === viewer.id);
    return {
      period,
      periodLabel: snapshot.periodLabel,
      entries: snapshot.ranked.slice(0, LEADERBOARD_SIZE).map(toView),
      viewerEntry: own ? toView(own) : null,
      contributorCount: snapshot.ranked.length,
    };
  }

  async getStanding(userId: UserId): Promise<ContributorStanding> {
    const [semester, allTime] = await Promise.all([
      this.snapshot("semester"),
      this.snapshot("all"),
    ]);
    const inSemester = semester.ranked.find((item) => item.userId === userId);
    const overall = allTime.ranked.find((item) => item.userId === userId);
    return {
      semester: inSemester
        ? { rank: inSemester.rank, points: inSemester.points, periodLabel: semester.periodLabel }
        : null,
      allTime: overall ? { rank: overall.rank, points: overall.points } : null,
      totals: {
        notes: overall?.notes ?? 0,
        questions: overall?.questions ?? 0,
        answers: overall?.answers ?? 0,
        replies: overall?.replies ?? 0,
        upvotesReceived: overall?.upvotesReceived ?? 0,
        acceptedAnswers: overall?.acceptedAnswers ?? 0,
      },
    };
  }

  private async snapshot(period: LeaderboardPeriod): Promise<RankedSnapshot> {
    const now = this.deps.clock().getTime();
    const cached = this.cache.get(period);
    if (cached && cached.expiresAt > now) return cached;

    let periodLabel: string | null = null;
    let totals: ContributionTotals[];
    if (period === "semester") {
      const today = new Date(now).toISOString().slice(0, 10);
      const current = leaderboardPeriod(await this.deps.catalog.listPeriods(), today);
      periodLabel = current?.label ?? null;
      totals = current ? await this.deps.contributions.listTotals(periodRange(current)) : [];
    } else {
      totals = await this.deps.contributions.listTotals();
    }

    const [accountList, programs] = await Promise.all([
      this.deps.accounts.listByIds(totals.map((item) => item.userId)),
      this.deps.catalog.listPrograms(),
    ]);
    // Suspended and deleted accounts are not listed.
    const accounts = new Map(
      accountList
        .filter((account) => account.status === "active")
        .map((account) => [account.id, account]),
    );
    const ranked = rankContributions(
      totals.filter((item) => accounts.has(item.userId)),
      (userId) => accounts.get(userId)?.displayName ?? "",
    );
    const snapshot: RankedSnapshot = {
      periodLabel,
      ranked,
      accounts,
      programNames: new Map(programs.map((program) => [program.id, program.name])),
      expiresAt: now + this.deps.cacheTtlMs,
    };
    if (this.deps.cacheTtlMs > 0) this.cache.set(period, snapshot);
    return snapshot;
  }
}
