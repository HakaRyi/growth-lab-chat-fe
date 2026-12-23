import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { checkAuthSource } from "../../lib/i18n/check-auth-source.mjs";

async function moduleUrl(path, replacements = {}) {
  let source = await readFile(new URL(path, import.meta.url), "utf8");
  for (const [from, to] of Object.entries(replacements)) source = source.replaceAll(from, to);
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  return `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
}
const catalogUrl = await moduleUrl("../../lib/i18n/auth-messages.ts");
const { enAuth, viAuth } = await import(catalogUrl);
const keys = new Set(Object.keys(enAuth));
const apiUrl = await moduleUrl("./auth-api.ts");
const { ApiError } = await import(apiUrl);
const { authErrorKey, credentialError, newPasswordError } = await import(await moduleUrl("./auth-messages.ts", { "./auth-api": apiUrl }));

test("English and Vietnamese contain every auth/profile key with nonempty translations", () => {
  assert.deepEqual(Object.keys(enAuth).sort(), Object.keys(viAuth).sort());
  for (const key of keys) {
    assert.ok(enAuth[key].trim(), key);
    assert.ok(viAuth[key].trim(), key);
    assert.notEqual(enAuth[key], key);
    assert.notEqual(viAuth[key], key);
  }
});

test("covered auth/profile files cannot introduce visible literals or missing translation keys", async () => {
  const paths = ["./auth-ui.tsx", "./profile-settings.tsx", "./oauth-callback-client.tsx", "../../../app/(workspace)/settings/profile/page.tsx",
    ...["login", "register", "forgot-password", "reset-password", "verify-email", "check-email", "oauth/callback"].map((route) => `../../../app/(auth)/${route}/page.tsx`)];
  for (const path of paths) assert.deepEqual(checkAuthSource(await readFile(new URL(path, import.meta.url), "utf8"), keys), [], path);
});

test("source guard rejects text, labels, ternaries, constants, notices, raw API errors and unknown keys", () => {
  for (const source of ["<button>New English copy</button>", '<Input placeholder="New text" />', '<button>{show ? "Hide" : "Show"}</button>', 'const label = "Hard coded"; <p>{label}</p>', 'setError("Request failed")', '<p>{error.message}</p>', '<p>{t("auth.unknown")}</p>', 'toast({ title: "Saved" })', '<AuthShell title="Raw heading" />']) {
    assert.ok(checkAuthSource(source, keys).length > 0, source);
  }
  assert.deepEqual(checkAuthSource('<button>{t("auth.signIn")}</button>', keys), []);
});

test("known backend errors map to keys that render in the current language", () => {
  for (const [status, message, expected] of [
    [401, "Invalid email or password", "auth.error.credentials"],
    [401, "Account is disabled or email is not verified", "auth.error.accountUnavailable"],
    [401, "Current password is incorrect", "auth.error.currentPassword"],
    [409, "Email is already registered", "auth.error.emailRegistered"],
    [400, "Token is invalid or expired", "auth.error.token"],
    [400, "Untranslated validation details", "auth.error.validation"],
    [429, "Throttle", "auth.error.rateLimit"],
    [500, "Internal infrastructure details", "auth.error.generic"],
    [500, "constructor", "auth.error.generic"],
  ]) {
    const key = authErrorKey(new ApiError(status, message));
    assert.equal(key, expected);
    assert.notEqual(enAuth[key], viAuth[key]);
    assert.ok(enAuth[key] && viAuth[key]);
  }
  assert.equal(authErrorKey(new TypeError("Network failure")), "auth.error.generic");
});

test("client validation returns keys rather than browser-language strings", () => {
  assert.equal(credentialError("invalid", "password"), "auth.validation.email");
  assert.equal(credentialError("person@example.com", ""), "auth.validation.passwordRequired");
  assert.equal(credentialError("person@example.com", "old-password"), null);
  assert.equal(credentialError("person@local", "old-password"), null);
  assert.equal(newPasswordError("short"), "auth.validation.passwordLength");
  assert.equal(newPasswordError(" ".repeat(8)), "auth.validation.passwordLength");
  assert.equal(newPasswordError("x".repeat(51)), "auth.validation.passwordLength");
  assert.equal(newPasswordError("password1", "password2"), "auth.validation.passwordMismatch");
  assert.equal(newPasswordError("password1", "password1"), null);
});
