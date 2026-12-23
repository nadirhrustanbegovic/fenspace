import { describe, expect, it } from "vitest";
import { overviewToForm, parseOverviewForm } from "@/domain/catalog-admin";
import { toViewer, type Viewer } from "@/domain/identity";
import { can } from "@/domain/permissions";
import type { MockStore } from "@/server/adapters/mock";
import { setupServices } from "./helpers";

function viewer(store: MockStore, id: string): Viewer {
  const account = store.accounts.get(id);
  if (!account) throw new Error(`no account ${id}`);
  return toViewer(account);
}

const REASON = { note: "Approved by the student council." };

describe("users and roles (D-41)", () => {
  it("is only for admins", async () => {
    const { services, store } = setupServices();
    const moderator = viewer(store, "usr_demo_moderator");
    expect(can("moderator", "audit:read")).toBe(false);
    expect(can("admin", "audit:read")).toBe(true);
    expect(await services.admin.searchAccounts(moderator, "Lena")).toBeNull();
    expect(await services.admin.listAudit(moderator, 1)).toBeNull();
    expect(
      await services.admin.setRole(moderator, "usr_sample_01", "moderator", REASON),
    ).toMatchObject({ ok: false, error: { kind: "forbidden" } });
  });

  it("finds accounts by name or email and marks the ones that can't be changed", async () => {
    const { services, store } = setupServices();
    const admin = viewer(store, "usr_demo_admin");
    expect(await services.admin.searchAccounts(admin, "L")).toEqual([]);
    const found = await services.admin.searchAccounts(admin, "Lena");
    expect(found?.map((account) => account.displayName)).toEqual(["Lena Sample"]);
    expect(found?.[0]).toMatchObject({ canManage: true, roleLabel: "Student" });

    const demo = await services.admin.searchAccounts(admin, "demo.");
    const byName = new Map(demo?.map((account) => [account.displayName, account]));
    expect(byName.get("Demo Admin")).toMatchObject({ isSelf: true, canManage: false });
    expect(byName.get("Demo Moderator")?.canManage).toBe(true);
  });

  it("grants and revokes moderator access with a reason, never admin", async () => {
    const { services, store } = setupServices();
    const admin = viewer(store, "usr_demo_admin");

    expect(
      await services.admin.setRole(admin, "usr_sample_01", "moderator", { note: "" }),
    ).toMatchObject({ ok: false, error: { kind: "validation" } });
    expect(await services.admin.setRole(admin, "usr_sample_01", "admin", REASON)).toMatchObject({
      ok: false,
      error: { kind: "validation" },
    });
    expect((await services.admin.setRole(admin, "usr_sample_01", "moderator", REASON)).ok).toBe(
      true,
    );
    expect(store.accounts.get("usr_sample_01")?.role).toBe("moderator");
    expect(store.audit.at(-1)).toMatchObject({
      actorId: admin.id,
      action: "account.role",
      targetType: "account",
      targetId: "usr_sample_01",
      reason: REASON.note,
      details: { from: "student", to: "moderator" },
    });
    expect((await services.admin.setRole(admin, "usr_sample_01", "student", REASON)).ok).toBe(true);
    expect(store.accounts.get("usr_sample_01")?.role).toBe("student");

    // Not themselves, not other admins, not unknown accounts.
    expect(await services.admin.setRole(admin, admin.id, "student", REASON)).toMatchObject({
      ok: false,
      error: { kind: "forbidden" },
    });
    store.accounts.set("usr_sample_02", { ...store.accounts.get("usr_sample_02")!, role: "admin" });
    expect(await services.admin.setRole(admin, "usr_sample_02", "student", REASON)).toMatchObject({
      ok: false,
      error: { kind: "forbidden" },
    });
    expect(await services.admin.setRole(admin, "usr_nobody", "student", REASON)).toMatchObject({
      ok: false,
      error: { kind: "not_found" },
    });
  });

  it("suspends an account, which ends its sessions, and reactivates it", async () => {
    const { services, store, dev } = setupServices();
    const admin = viewer(store, "usr_demo_admin");
    const session = await dev.signInAsDemo("usr_demo_business");
    const token = session?.token ?? "";
    expect(token).not.toBe("");
    expect(await services.auth.getViewer(token)).not.toBeNull();

    expect(
      (await services.admin.setStatus(admin, "usr_demo_business", "suspended", REASON)).ok,
    ).toBe(true);
    expect(await services.auth.getViewer(token)).toBeNull();
    expect((await services.admin.setStatus(admin, "usr_demo_business", "active", REASON)).ok).toBe(
      true,
    );
    expect(await services.auth.getViewer(token)).not.toBeNull();
    expect(store.audit.slice(-2).map((entry) => entry.action)).toEqual([
      "account.suspend",
      "account.reactivate",
    ]);
  });

  it("corrects display names and pages through the audit log", async () => {
    const { services, store } = setupServices();
    const admin = viewer(store, "usr_demo_admin");
    expect(
      await services.admin.rename(admin, "usr_sample_01", { displayName: "L", note: REASON.note }),
    ).toMatchObject({ ok: false, error: { kind: "validation" } });
    expect(
      (
        await services.admin.rename(admin, "usr_sample_01", {
          displayName: "Lena Sample-Novak",
          note: "Name changed after marriage.",
        })
      ).ok,
    ).toBe(true);
    expect(store.accounts.get("usr_sample_01")?.displayName).toBe("Lena Sample-Novak");

    const page = await services.admin.listAudit(admin, 1);
    expect(page?.entries[0]).toMatchObject({
      actionLabel: expect.any(String),
      actorName: "Demo Admin",
      targetLabel: "Account: Lena Sample-Novak",
      reason: "Name changed after marriage.",
    });
    expect(page?.total).toBe(store.audit.length);
    expect((await services.admin.listAudit(admin, 999))?.page).toBe(page?.pageCount);
  });
});

describe("catalog admin (own data only)", () => {
  it("updates semester dates and weeks; dropped weeks come back when re-added", async () => {
    const { services, store } = setupServices();
    const admin = viewer(store, "usr_demo_admin");
    const moderator = viewer(store, "usr_demo_moderator");
    const period = "per_2026_27_fall";
    const offering = "off_csx101_2026_27_fall";
    const weeks = () =>
      [...store.weeks.values()].filter((week) => week.offeringId === offering).length;

    expect(await services.catalogAdmin.listPeriods(moderator)).toBeNull();
    const periods = await services.catalogAdmin.listPeriods(admin);
    const fall = periods?.find((item) => item.id === period);
    expect(fall).toMatchObject({ weekCount: 15, status: "current" });

    const input = { startsOn: fall!.startsOn, endsOn: fall!.endsOn, weekCount: "10" };
    expect(
      await services.catalogAdmin.updatePeriod(admin, period, { ...input, endsOn: "2026-01-01" }),
    ).toMatchObject({ ok: false, error: { kind: "validation" } });
    expect(
      await services.catalogAdmin.updatePeriod(admin, period, { ...input, weekCount: "31" }),
    ).toMatchObject({ ok: false, error: { kind: "validation" } });
    expect(await services.catalogAdmin.updatePeriod(moderator, period, input)).toMatchObject({
      ok: false,
      error: { kind: "forbidden" },
    });

    expect((await services.catalogAdmin.updatePeriod(admin, period, input)).ok).toBe(true);
    expect(weeks()).toBe(10);
    expect(store.audit.at(-1)).toMatchObject({ action: "period.update", reason: null });
    expect(
      (await services.catalogAdmin.updatePeriod(admin, period, { ...input, weekCount: "15" })).ok,
    ).toBe(true);
    expect(weeks()).toBe(15);
    expect(store.weeks.has(`${offering}_w12`)).toBe(true);
  });

  it("adds offerings (one per semester) and sets their professor", async () => {
    const { services, store } = setupServices();
    const admin = viewer(store, "usr_demo_admin");
    const course = await services.catalogAdmin.getCourse(admin, "crs_csx101");
    expect(course?.offerings.length).toBeGreaterThan(0);
    const used = course!.offerings[0]!.periodId;
    const free = course!.availablePeriods[0]!.id;

    expect(
      await services.catalogAdmin.createOffering(admin, "crs_csx101", {
        periodId: used,
        instructorId: "",
      }),
    ).toMatchObject({ ok: false, error: { kind: "validation" } });
    expect(
      await services.catalogAdmin.createOffering(admin, "crs_csx101", {
        periodId: free,
        instructorId: "ins_unknown",
      }),
    ).toMatchObject({ ok: false, error: { kind: "validation" } });
    const created = await services.catalogAdmin.createOffering(admin, "crs_csx101", {
      periodId: free,
      instructorId: "ins_ada",
    });
    expect(created.ok).toBe(true);
    const offeringId = created.ok ? created.value.offeringId : "";
    expect(store.offerings.get(offeringId)).toMatchObject({
      periodId: free,
      instructorIds: ["ins_ada"],
    });

    expect(
      (await services.catalogAdmin.setOfferingInstructor(admin, offeringId, { instructorId: "" }))
        .ok,
    ).toBe(true);
    expect(store.offerings.get(offeringId)?.instructorIds).toEqual([]);
    expect(store.audit.slice(-2).map((entry) => entry.action)).toEqual([
      "offering.create",
      "offering.update",
    ]);
  });

  it("parses and saves course overviews with their sources", async () => {
    const { services, store } = setupServices();
    const admin = viewer(store, "usr_demo_admin");
    const offering = "off_csx101_2026_27_fall";
    const view = await services.catalogAdmin.getOverview(admin, offering);
    expect(view?.course.code).toBe("CSX 101");

    const values = {
      ...view!.values,
      assessmentContent: "Midterm: 30\nFinal exam - 50 %\nLabs: 20",
      assessmentSource: "official",
      assessmentNote: "Course syllabus, Fall 2026/27",
      attendanceContent: "",
      resourcesContent: "Think Python\n\n  Python Tutor  ",
      resourcesSource: "student",
      resourcesNote: "Reported by students",
      adviceContent: "",
    };
    const parsed = parseOverviewForm(values);
    expect(parsed).toEqual({
      ok: true,
      value: [
        {
          kind: "assessment",
          items: [
            { component: "Midterm", weightPercent: 30 },
            { component: "Final exam", weightPercent: 50 },
            { component: "Labs", weightPercent: 20 },
          ],
          source: "official",
          sourceNote: "Course syllabus, Fall 2026/27",
        },
        {
          kind: "resources",
          items: ["Think Python", "Python Tutor"],
          source: "student",
          sourceNote: "Reported by students",
        },
      ],
    });
    expect(
      parseOverviewForm({ ...values, assessmentContent: "Midterm: 60\nFinal: 50" }),
    ).toMatchObject({
      ok: false,
      error: { assessmentContent: [expect.stringContaining("110%")] },
    });
    expect(parseOverviewForm({ ...values, assessmentContent: "Midterm thirty" })).toMatchObject({
      ok: false,
    });
    expect(parseOverviewForm({ ...values, resourcesNote: " " })).toMatchObject({
      ok: false,
      error: { resourcesNote: [expect.any(String)] },
    });

    expect((await services.catalogAdmin.saveOverview(admin, offering, values)).ok).toBe(true);
    const saved = store.overviews.get(offering);
    expect(saved?.sections.map((section) => section.kind)).toEqual(["assessment", "resources"]);
    expect(overviewToForm(saved!).assessmentContent).toBe("Midterm: 30\nFinal exam: 50\nLabs: 20");
    expect(
      await services.catalogAdmin.saveOverview(
        viewer(store, "usr_demo_moderator"),
        offering,
        values,
      ),
    ).toMatchObject({ ok: false, error: { kind: "forbidden" } });
  });
});
