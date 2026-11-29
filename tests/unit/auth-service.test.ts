import { describe, expect, it } from "vitest";
import { DAY, MINUTE, setupServices, validRegistration } from "./helpers";

const EMAIL = "amina.hodzic@student.ius.edu.ba";

describe("registration", () => {
  it("creates the account only after the emailed link is confirmed", async () => {
    const { services, store, latestToken, latestMail } = setupServices();
    const accountsBefore = store.accounts.size;

    expect((await services.auth.register(validRegistration())).ok).toBe(true);
    expect(store.accounts.size).toBe(accountsBefore);
    expect((await latestMail(EMAIL))?.subject).toBe("Confirm your FENSpace account");

    const token = await latestToken(EMAIL);
    expect(token).toBeTruthy();
    expect(await services.auth.checkSignInLink(token!)).toBe("valid");

    const result = await services.auth.completeSignIn(token!);
    if (!result.ok) throw new Error(`sign-in failed: ${result.error}`);
    expect(result.value.redirectTo).toBe("/dashboard");
    expect(store.accounts.size).toBe(accountsBefore + 1);

    const viewer = await services.auth.getViewer(result.value.session.token);
    expect(viewer).toMatchObject({
      displayName: "Amina Hodžić",
      email: EMAIL,
      programId: "prg_ce",
      yearOfStudy: 2,
      role: "student",
    });
  });

  it("does not send anything for ineligible addresses", async () => {
    const { services, dev } = setupServices();
    for (const email of ["amina@gmail.com", "staff@ius.edu.ba", "amina+x@student.ius.edu.ba"]) {
      const result = await services.auth.register(validRegistration({ email }));
      expect(result.ok).toBe(false);
      if (!result.ok && result.error.kind === "validation") {
        expect(result.error.fieldErrors.email?.length).toBeGreaterThan(0);
      }
    }
    expect(await dev.listMailbox()).toHaveLength(0);
  });

  it("rejects unknown study programs", async () => {
    const { services } = setupServices();
    const result = await services.auth.register(validRegistration({ programId: "prg_nope" }));
    expect(result).toEqual({
      ok: false,
      error: {
        kind: "validation",
        fieldErrors: { programId: ["Choose a program from the list."] },
      },
    });
  });

  it("does not reveal or duplicate an existing account", async () => {
    const { services, store, latestMail, latestToken } = setupServices();
    const existing = "demo.student@student.ius.edu.ba";
    const accountsBefore = store.accounts.size;

    const result = await services.auth.register(
      validRegistration({ email: existing, displayName: "Impostor" }),
    );
    expect(result.ok).toBe(true);
    expect((await latestMail(existing))?.subject).toBe("Sign in to FENSpace");

    const signIn = await services.auth.completeSignIn((await latestToken(existing))!);
    if (!signIn.ok) throw new Error("expected sign-in");
    expect(store.accounts.size).toBe(accountsBefore);
    expect((await services.auth.getViewer(signIn.value.session.token))?.displayName).toBe(
      "Demo Student",
    );
  });
});

describe("magic links", () => {
  it("work exactly once", async () => {
    const { services, latestToken } = setupServices();
    await services.auth.register(validRegistration());
    const token = (await latestToken(EMAIL))!;

    expect((await services.auth.completeSignIn(token)).ok).toBe(true);
    expect(await services.auth.completeSignIn(token)).toEqual({ ok: false, error: "invalid_link" });
    expect(await services.auth.checkSignInLink(token)).toBe("invalid");
  });

  it("expire after 15 minutes", async () => {
    const { services, latestToken, advance } = setupServices();
    await services.auth.register(validRegistration());
    const token = (await latestToken(EMAIL))!;

    advance(15 * MINUTE + 1);
    expect(await services.auth.checkSignInLink(token)).toBe("invalid");
    expect(await services.auth.completeSignIn(token)).toEqual({ ok: false, error: "invalid_link" });
  });

  it("are invalidated when a newer link is requested", async () => {
    const { services, latestToken } = setupServices();
    await services.auth.register(validRegistration());
    const first = (await latestToken(EMAIL))!;
    await services.auth.register(validRegistration());
    const second = (await latestToken(EMAIL))!;

    expect(first).not.toBe(second);
    expect(await services.auth.checkSignInLink(first)).toBe("invalid");
    expect(await services.auth.checkSignInLink(second)).toBe("valid");
  });

  it("reject malformed tokens without a lookup", async () => {
    const { services } = setupServices();
    expect(await services.auth.checkSignInLink("short")).toBe("invalid");
    expect(await services.auth.checkSignInLink("x".repeat(500))).toBe("invalid");
    expect(await services.auth.completeSignIn("../../etc/passwd")).toEqual({
      ok: false,
      error: "invalid_link",
    });
  });
});

describe("sign-in", () => {
  it("sends a sign-in link to existing accounts and keeps a safe redirect", async () => {
    const { services, latestMail, latestToken } = setupServices();
    const email = "demo.student@student.ius.edu.ba";

    await services.auth.requestSignIn({ email, next: "/courses?program=prg_ce" });
    expect((await latestMail(email))?.subject).toBe("Your FENSpace sign-in link");
    const result = await services.auth.completeSignIn((await latestToken(email))!);
    if (!result.ok) throw new Error("expected sign-in");
    expect(result.value.redirectTo).toBe("/courses?program=prg_ce");
  });

  it("drops unsafe redirects", async () => {
    const { services, latestToken } = setupServices();
    const email = "demo.student@student.ius.edu.ba";
    await services.auth.requestSignIn({ email, next: "https://evil.example" });
    const result = await services.auth.completeSignIn((await latestToken(email))!);
    if (!result.ok) throw new Error("expected sign-in");
    expect(result.value.redirectTo).toBe("/dashboard");
  });

  it("answers unknown addresses the same way, with a registration hint instead of a link", async () => {
    const { services, latestMail, latestToken } = setupServices();
    const email = "nobody.here@student.ius.edu.ba";
    expect((await services.auth.requestSignIn({ email })).ok).toBe(true);
    const mail = await latestMail(email);
    expect(mail?.subject).toBe("FENSpace sign-in request");
    expect(mail?.links).toEqual(["http://localhost:3000/register"]);
    expect(await latestToken(email)).toBeNull();
  });

  it("blocks suspended accounts, including existing sessions", async () => {
    const { services, store, dev, latestToken } = setupServices();
    const email = "demo.student@student.ius.edu.ba";
    const session = (await dev.signInAsDemo("usr_demo_student"))!;
    await services.auth.requestSignIn({ email });
    const token = (await latestToken(email))!;

    store.accounts.get("usr_demo_student")!.status = "suspended";

    expect(await services.auth.getViewer(session.token)).toBeNull();
    expect(await services.auth.completeSignIn(token)).toEqual({
      ok: false,
      error: "account_unavailable",
    });
  });

  it("rate-limits link requests per address", async () => {
    const { services, advance } = setupServices();
    const email = "demo.student@student.ius.edu.ba";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await services.auth.requestSignIn({ email })).ok).toBe(true);
    }
    const limited = await services.auth.requestSignIn({ email });
    expect(limited.ok).toBe(false);
    if (!limited.ok) expect(limited.error.kind).toBe("rate_limited");

    advance(15 * MINUTE);
    expect((await services.auth.requestSignIn({ email })).ok).toBe(true);
  });
});

describe("sessions", () => {
  it("end on sign-out", async () => {
    const { services, dev } = setupServices();
    const session = (await dev.signInAsDemo("usr_demo_admin"))!;
    expect((await services.auth.getViewer(session.token))?.role).toBe("admin");

    await services.auth.signOut(session.token);
    expect(await services.auth.getViewer(session.token)).toBeNull();
  });

  it("expire after 30 days", async () => {
    const { services, dev, advance } = setupServices();
    const session = (await dev.signInAsDemo("usr_demo_student"))!;
    advance(30 * DAY - MINUTE);
    expect(await services.auth.getViewer(session.token)).not.toBeNull();
    advance(2 * MINUTE);
    expect(await services.auth.getViewer(session.token)).toBeNull();
  });

  it("ignore missing and malformed tokens", async () => {
    const { services } = setupServices();
    expect(await services.auth.getViewer(undefined)).toBeNull();
    expect(await services.auth.getViewer("not-a-token")).toBeNull();
  });
});

describe("development sign-in", () => {
  it("only works for fictional demo accounts", async () => {
    const { services, dev, latestToken } = setupServices();
    await services.auth.register(validRegistration());
    const registered = await services.auth.completeSignIn((await latestToken(EMAIL))!);
    if (!registered.ok) throw new Error("expected sign-in");
    const realId = (await services.auth.getViewer(registered.value.session.token))!.id;

    expect(await dev.signInAsDemo(realId)).toBeNull();
    expect(await dev.signInAsDemo("usr_demo_moderator")).not.toBeNull();
    expect((await dev.listDemoAccounts()).map((account) => account.role)).toEqual([
      "student",
      "student",
      "moderator",
      "admin",
    ]);
  });
});
