import "server-only";
import * as z from "zod";
import { registrationSchema, signInSchema } from "@/domain/auth-schemas";
import { toViewer, type Account, type Viewer } from "@/domain/identity";
import { safeRedirectPath } from "@/domain/redirect";
import { err, ok, type Result } from "@/domain/result";
import type { Clock } from "@/server/clock";
import { isWellFormedToken } from "@/server/crypto";
import {
  DuplicateEmailError,
  type AccountRepository,
  type AuthGateway,
  type CatalogRepository,
  type Mailer,
  type MagicLinkRequest,
  type PendingRegistration,
  type SessionHandle,
} from "@/server/ports";
import type { RateLimiter } from "@/server/rate-limit";
import {
  alreadyRegisteredEmail,
  noAccountEmail,
  signInEmail,
  verifyRegistrationEmail,
} from "./email-templates";

export type FieldErrors = Record<string, string[] | undefined>;

export type AuthFormError =
  | { kind: "validation"; fieldErrors: FieldErrors }
  | { kind: "rate_limited"; retryAfterSeconds: number };

export type SignInFailure = "invalid_link" | "account_unavailable";

export interface AuthServiceDeps {
  accounts: AccountRepository;
  catalog: CatalogRepository;
  gateway: AuthGateway;
  mailer: Mailer;
  rateLimiter: RateLimiter;
  clock: Clock;
  allowedEmailDomains: readonly string[];
  appUrl: string;
}

/**
 * Registration, passwordless sign-in and session lookup.
 *
 * - Eligibility (exact student domain, no "+tag") is enforced here, on the server.
 * - No account exists until the emailed link is confirmed, so nobody can claim
 *   another student's address or pre-register it with a name of their choosing.
 * - Responses never reveal whether an address already has an account.
 */
export class AuthService {
  private readonly registrationSchema;
  private readonly signInSchema;

  constructor(private readonly deps: AuthServiceDeps) {
    this.registrationSchema = registrationSchema(deps.allowedEmailDomains);
    this.signInSchema = signInSchema(deps.allowedEmailDomains);
  }

  async register(input: unknown): Promise<Result<void, AuthFormError>> {
    const parsed = this.registrationSchema.safeParse(input);
    if (!parsed.success) return err(validationError(parsed.error));
    const { email, displayName, programId, yearOfStudy } = parsed.data;

    if (!(await this.deps.catalog.getProgram(programId))) {
      return err({
        kind: "validation",
        fieldErrors: { programId: ["Choose a program from the list."] },
      });
    }

    const limited = this.consumeRateLimit(email);
    if (limited) return err(limited);

    const existing = await this.deps.accounts.findByEmail(email);
    if (existing) {
      if (existing.status === "active") {
        await this.sendMagicLink({ email, purpose: "sign-in" }, (url, ttlMinutes) =>
          alreadyRegisteredEmail({ url, ttlMinutes }),
        );
      }
      return ok(undefined);
    }

    await this.sendMagicLink(
      { email, purpose: "register", pendingRegistration: { displayName, programId, yearOfStudy } },
      (url, ttlMinutes) => verifyRegistrationEmail({ displayName, url, ttlMinutes }),
    );
    return ok(undefined);
  }

  async requestSignIn(input: unknown): Promise<Result<void, AuthFormError>> {
    const parsed = this.signInSchema.safeParse(input);
    if (!parsed.success) return err(validationError(parsed.error));
    const { email, next } = parsed.data;

    const limited = this.consumeRateLimit(email);
    if (limited) return err(limited);

    const account = await this.deps.accounts.findByEmail(email);
    if (!account) {
      await this.deps.mailer.send({
        to: email,
        ...noAccountEmail({ registerUrl: `${this.deps.appUrl}/register` }),
      });
    } else if (account.status === "active") {
      await this.sendMagicLink(
        { email, purpose: "sign-in", redirectTo: next ? safeRedirectPath(next) : null },
        (url, ttlMinutes) => signInEmail({ url, ttlMinutes }),
      );
    }
    return ok(undefined);
  }

  /** Non-consuming validity check for the confirmation page. */
  async checkSignInLink(token: string): Promise<"valid" | "invalid"> {
    if (!isWellFormedToken(token)) return "invalid";
    return (await this.deps.gateway.inspectMagicLink(token)) ? "valid" : "invalid";
  }

  /** Redeems a link (exactly once), creates the account for registrations, and starts a session. */
  async completeSignIn(
    token: string,
  ): Promise<Result<{ session: SessionHandle; redirectTo: string }, SignInFailure>> {
    if (!isWellFormedToken(token)) return err("invalid_link");
    const claim = await this.deps.gateway.redeemMagicLink(token);
    if (!claim) return err("invalid_link");

    let account = await this.deps.accounts.findByEmail(claim.email);
    if (!account && claim.purpose === "register" && claim.pendingRegistration) {
      account = await this.createVerifiedAccount(claim.email, claim.pendingRegistration);
    }
    if (!account || account.status !== "active") return err("account_unavailable");

    const session = await this.deps.gateway.createSession(account.id);
    return ok({ session, redirectTo: safeRedirectPath(claim.redirectTo) });
  }

  async getViewer(sessionToken: string | undefined): Promise<Viewer | null> {
    if (!sessionToken || !isWellFormedToken(sessionToken)) return null;
    const session = await this.deps.gateway.resolveSession(sessionToken);
    if (!session) return null;
    const account = await this.deps.accounts.findById(session.userId);
    return account && account.status === "active" ? toViewer(account) : null;
  }

  async signOut(sessionToken: string | undefined): Promise<void> {
    if (sessionToken && isWellFormedToken(sessionToken)) {
      await this.deps.gateway.revokeSession(sessionToken);
    }
  }

  private async createVerifiedAccount(
    email: string,
    pending: PendingRegistration,
  ): Promise<Account | null> {
    if (!(await this.deps.catalog.getProgram(pending.programId))) return null;
    const now = this.deps.clock();
    try {
      return await this.deps.accounts.create({
        email,
        displayName: pending.displayName,
        programId: pending.programId,
        yearOfStudy: pending.yearOfStudy,
        emailVerifiedAt: now,
        createdAt: now,
      });
    } catch (error) {
      // Two registration links redeemed concurrently: the second one signs in.
      if (error instanceof DuplicateEmailError) return this.deps.accounts.findByEmail(email);
      throw error;
    }
  }

  private async sendMagicLink(
    request: MagicLinkRequest,
    template: (url: string, ttlMinutes: number) => { subject: string; text: string },
  ) {
    const { token } = await this.deps.gateway.issueMagicLink(request);
    const url = `${this.deps.appUrl}/verify?token=${encodeURIComponent(token)}`;
    await this.deps.mailer.send({
      to: request.email,
      ...template(url, this.deps.gateway.magicLinkTtlMinutes),
    });
  }

  private consumeRateLimit(email: string): AuthFormError | null {
    const decision = this.deps.rateLimiter.consume(`email-link:${email}`);
    if (decision.allowed) return null;
    return {
      kind: "rate_limited",
      retryAfterSeconds: Math.max(1, Math.ceil(decision.retryAfterMs / 1000)),
    };
  }
}

function validationError(error: z.ZodError): AuthFormError {
  return { kind: "validation", fieldErrors: z.flattenError(error).fieldErrors as FieldErrors };
}
