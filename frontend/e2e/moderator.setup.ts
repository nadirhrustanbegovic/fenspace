import { expect, test as setup, type APIRequestContext } from "@playwright/test";
import { ADMIN_STATE, DOMAIN, latestEmail, MODERATOR_STATE } from "./helpers.ts";

// Runs once before the other tests. Signing in sends a one-time link, and a new link replaces
// the previous one, so tests running in parallel would cancel each other's links.
async function signInAndSave(request: APIRequestContext, email: string, file: string) {
  const login = await request.post("/api/auth/login", { data: { email: email } });
  expect(login.ok()).toBe(true);
  const message = await latestEmail(request, email);
  const token = (message.link ?? "").split("/verify/")[1];
  const verify = await request.post("/api/auth/verify", { data: { token: token } });
  expect(verify.ok()).toBe(true);
  await request.storageState({ path: file });
}

setup("sign in as the demo moderator", async ({ request }) => {
  await signInAndSave(request, `demo.moderator@${DOMAIN}`, MODERATOR_STATE);
});

setup("sign in as the demo admin", async ({ request }) => {
  await signInAndSave(request, `demo.admin@${DOMAIN}`, ADMIN_STATE);
});
