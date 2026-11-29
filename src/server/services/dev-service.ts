import "server-only";
import type { Role } from "@/domain/identity";
import type {
  AuthGateway,
  CatalogRepository,
  DevMailboxEntry,
  DevTools,
  SessionHandle,
} from "@/server/ports";

export interface DemoAccountSummary {
  id: string;
  displayName: string;
  role: Role;
  programName: string;
}

/**
 * DEVELOPMENT ONLY: dev mailbox and one-click demo sign-in. The composition root
 * creates this service only for the mock auth provider outside production.
 */
export class DevService {
  constructor(
    private readonly deps: { tools: DevTools; gateway: AuthGateway; catalog: CatalogRepository },
  ) {}

  listMailbox(): Promise<DevMailboxEntry[]> {
    return this.deps.tools.listMailbox();
  }

  async listDemoAccounts(): Promise<DemoAccountSummary[]> {
    const [accounts, programs] = await Promise.all([
      this.deps.tools.listDemoAccounts(),
      this.deps.catalog.listPrograms(),
    ]);
    const programNames = new Map(programs.map((program) => [program.id, program.name]));
    return accounts
      .filter((account) => account.status === "active")
      .map((account) => ({
        id: account.id,
        displayName: account.displayName,
        role: account.role,
        programName: programNames.get(account.programId) ?? "Unknown program",
      }));
  }

  /** Only fictional demo accounts can be entered this way. */
  async signInAsDemo(accountId: string): Promise<SessionHandle | null> {
    const accounts = await this.deps.tools.listDemoAccounts();
    const demo = accounts.find(
      (account) => account.id === accountId && account.status === "active",
    );
    return demo ? this.deps.gateway.createSession(demo.id) : null;
  }
}
