import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("./auth-api.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
});
const { apiFetch } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

function authEnvironment() {
  const original = { fetch: globalThis.fetch, window: globalThis.window, sessionStorage: globalThis.sessionStorage };
  const values = new Map([["project-go-access-token", "old-token"]]);
  const events = [];
  globalThis.sessionStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  globalThis.window = { dispatchEvent: (event) => { events.push(event.type); return true; } };
  return {
    values,
    events,
    restore() {
      globalThis.fetch = original.fetch;
      globalThis.window = original.window;
      globalThis.sessionStorage = original.sessionStorage;
    },
  };
}

test("401 refresh retries with the new bearer token even when the caller supplied a stale Authorization header", async () => {
  const environment = authEnvironment();
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ path: new URL(url).pathname, init });
    if (requests.length === 1) return Response.json({ message: "Expired" }, { status: 401 });
    if (requests.length === 2) return Response.json({ accessToken: "new-token" });
    return Response.json({ success: true, data: [] });
  };
  try {
    const response = await apiFetch("/api/v1/projects/project-id/sprints", {
      headers: { Authorization: "Bearer old-token", "X-Test": "preserved" },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(requests.map(({ path }) => path), [
      "/api/v1/projects/project-id/sprints",
      "/api/v1/auth/refresh",
      "/api/v1/projects/project-id/sprints",
    ]);
    assert.equal(requests[0].init.headers.Authorization, "Bearer old-token");
    assert.equal(requests[1].init.method, "POST");
    assert.equal(requests[2].init.headers.Authorization, "Bearer new-token");
    assert.equal(requests[2].init.headers["X-Test"], "preserved");
    assert.ok(requests.every(({ init }) => init.credentials === "include"));
    assert.equal(environment.values.get("project-go-access-token"), "new-token");
    assert.deepEqual(environment.events, []);
  } finally {
    environment.restore();
  }
});

test("a final 401 after refreshing emits the session-expired event and does not retry indefinitely", async () => {
  const environment = authEnvironment();
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ path: new URL(url).pathname, init });
    if (requests.length === 2) return Response.json({ accessToken: "new-token" });
    return Response.json({ message: "Unauthorized" }, { status: 401 });
  };
  try {
    const response = await apiFetch("/api/v1/projects/project-id/sprints", {
      headers: { Authorization: "Bearer old-token" },
    });
    assert.equal(response.status, 401);
    assert.equal(requests.length, 3);
    assert.equal(requests[2].init.headers.Authorization, "Bearer new-token");
    assert.deepEqual(environment.events, ["project-go:session-expired"]);
  } finally {
    environment.restore();
  }
});

test("an unsuccessful refresh returns the initial 401 and emits the session-expired event", async () => {
  const environment = authEnvironment();
  const requests = [];
  globalThis.fetch = async (url) => {
    requests.push(new URL(url).pathname);
    return Response.json({ message: "Unauthorized" }, { status: 401 });
  };
  try {
    const response = await apiFetch("/api/v1/projects/project-id/sprints");
    assert.equal(response.status, 401);
    assert.deepEqual(requests, ["/api/v1/projects/project-id/sprints", "/api/v1/auth/refresh"]);
    assert.deepEqual(environment.events, ["project-go:session-expired"]);
  } finally {
    environment.restore();
  }
});

test("multipart requests leave Content-Type unset so fetch can add the boundary", async () => {
  const environment = authEnvironment();
  let request;
  globalThis.fetch = async (url, init) => {
    request = { url, init };
    return Response.json({ success: true });
  };
  try {
    const body = new FormData();
    body.append("body", "A comment");
    body.append("files", new Blob(["test"]), "test.txt");
    const response = await apiFetch("/api/v1/projects/project-id/issues/issue-id/comments", {
      method: "POST",
      body,
    });

    assert.equal(response.status, 200);
    assert.equal(new Headers(request.init.headers).get("Content-Type"), null);
    assert.equal(new Headers(request.init.headers).get("Authorization"), "Bearer old-token");
    assert.equal(request.init.body, body);
  } finally {
    environment.restore();
  }
});
