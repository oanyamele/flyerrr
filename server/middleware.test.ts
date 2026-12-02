import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ATTEMPTS_PER_ADDRESS, ATTEMPTS_PER_EMAIL, authThrottle } from "./middleware/authThrottle";
import { securityHeaders } from "./middleware/security";

// Unit tests for the request middleware. Each middleware is a plain function, so these run
// without Express, a server or a database: a fake request goes in, and we check what the fake
// response received and whether the request was passed on.

interface Sent { status?: number; body?: unknown; headers: Record<string, string>; passedOn: boolean }
const run = (handler: RequestHandler, req: { method: string; path?: string; ip?: string; body?: unknown; origin?: string }): Sent => {
  const sent: Sent = { headers: {}, passedOn: false };
  const res = {
    set(name: string, value: string) { sent.headers[name] = value; return this; },
    status(code: number) { sent.status = code; return this; },
    json(body: unknown) { sent.body = body; return this; },
  };
  const request = {
    method: req.method, path: req.path ?? "/", ip: req.ip ?? "10.0.0.1", body: req.body,
    get: (name: string) => (name.toLowerCase() === "origin" ? req.origin : undefined),
  };
  const next: NextFunction = () => { sent.passedOn = true; };
  void handler(request as unknown as Request, res as unknown as Response, next);
  return sent;
};
const login = (email: string, ip = "10.0.0.1") => ({ method: "POST", path: "/login", ip, body: { email } });
const LIMIT = ATTEMPTS_PER_EMAIL;

describe("authThrottle", () => {
  it("uses 30 attempts per email and 300 per address", () => {
    assert.equal(ATTEMPTS_PER_EMAIL, 30);
    assert.equal(ATTEMPTS_PER_ADDRESS, 300);
  });

  it("lets 30 guesses at one account through and refuses the 31st with 429 and Retry-After", () => {
    const throttle = authThrottle();
    for (let i = 0; i < LIMIT; i++) assert.equal(run(throttle, login("target@howard.edu")).passedOn, true, `attempt ${i + 1}`);
    const refused = run(throttle, login("target@howard.edu"));
    assert.equal(refused.passedOn, false);
    assert.equal(refused.status, 429);
    assert.equal(refused.headers["Retry-After"], "900");
    assert.deepEqual(refused.body, { error: "Too many attempts. Try again later." });
  });

  it("limits one email across many addresses, so rotating IPs does not help a password guesser", () => {
    const throttle = authThrottle();
    for (let i = 0; i < LIMIT; i++) assert.equal(run(throttle, login("target@howard.edu", `10.0.1.${i}`)).passedOn, true);
    assert.equal(run(throttle, login("target@howard.edu", "10.0.2.99")).status, 429);
    // A different email from a fresh address is unaffected.
    assert.equal(run(throttle, login("bystander@howard.edu", "10.0.3.1")).passedOn, true);
  });

  it("treats an email's letter case as the same account", () => {
    const throttle = authThrottle();
    for (let i = 0; i < LIMIT; i++) run(throttle, login(i % 2 ? "Target@Howard.edu" : "target@howard.edu", `10.0.4.${i}`));
    assert.equal(run(throttle, login("TARGET@HOWARD.EDU", "10.0.5.1")).status, 429);
  });

  it("lets a whole class share one address, then limits the address at 300", () => {
    const throttle = authThrottle();
    for (let i = 0; i < ATTEMPTS_PER_ADDRESS; i++) assert.equal(run(throttle, login(`classmate${i}@howard.edu`)).passedOn, true, `classmate ${i + 1}`);
    assert.equal(run(throttle, login("one-more@howard.edu")).status, 429);
    assert.equal(run(throttle, login("elsewhere@howard.edu", "10.9.9.9")).passedOn, true, "another address is unaffected");
  });

  it("takes a lower per-address limit when one is given", () => {
    const throttle = authThrottle(2);
    assert.equal(run(throttle, login("a@howard.edu")).passedOn, true);
    assert.equal(run(throttle, login("b@howard.edu")).passedOn, true);
    assert.equal(run(throttle, login("c@howard.edu")).status, 429);
  });

  it("counts sign-up attempts the same way as sign-in attempts", () => {
    const throttle = authThrottle();
    for (let i = 0; i < LIMIT; i++) run(throttle, { method: "POST", path: "/register", ip: `10.0.6.${i}`, body: { email: "new@howard.edu" } });
    assert.equal(run(throttle, login("new@howard.edu", "10.0.7.1")).status, 429);
  });

  it("does not count or block logout, session checks, or other methods", () => {
    const throttle = authThrottle();
    for (let i = 0; i < LIMIT + 5; i++) {
      assert.equal(run(throttle, { method: "POST", path: "/logout" }).passedOn, true);
      assert.equal(run(throttle, { method: "GET", path: "/session" }).passedOn, true);
      assert.equal(run(throttle, { method: "GET", path: "/login" }).passedOn, true);
    }
    assert.equal(run(throttle, login("fresh@howard.edu")).passedOn, true);
  });

  it("forgets attempts after the 15-minute window", (t) => {
    let now = 1_000_000;
    t.mock.method(Date, "now", () => now);
    const throttle = authThrottle();
    for (let i = 0; i < LIMIT; i++) run(throttle, login("target@howard.edu"));
    assert.equal(run(throttle, login("target@howard.edu")).status, 429);
    now += 15 * 60_000 - 1;
    assert.equal(run(throttle, login("target@howard.edu")).status, 429, "still blocked just before the window ends");
    now += 1;
    assert.equal(run(throttle, login("target@howard.edu")).passedOn, true, "allowed once the window ends");
  });

  it("refuses everyone once it is tracking 10,000 keys, so a flood cannot exhaust memory", () => {
    const throttle = authThrottle();
    // Each attempt records two keys: its IP and its email.
    for (let i = 0; i < 5_000; i++) run(throttle, login(`flood${i}@howard.edu`, `ip-${i}`));
    const refused = run(throttle, login("innocent@howard.edu", "ip-innocent"));
    assert.equal(refused.status, 429);
  });

  it("gives each app its own counters", () => {
    const first = authThrottle();
    for (let i = 0; i < LIMIT; i++) run(first, login("target@howard.edu"));
    assert.equal(run(first, login("target@howard.edu")).status, 429);
    assert.equal(run(authThrottle(), login("target@howard.edu")).passedOn, true);
  });

  it("does not crash on a body without an email", () => {
    const throttle = authThrottle();
    assert.equal(run(throttle, { method: "POST", path: "/login", body: undefined }).passedOn, true);
    assert.equal(run(throttle, { method: "POST", path: "/login", body: { email: 42 } }).passedOn, true);
  });
});

describe("securityHeaders", () => {
  const ORIGIN = "https://flyerrr.example";
  const handler = securityHeaders(ORIGIN);

  it("sets no-store and nosniff on every response", () => {
    for (const method of ["GET", "POST"]) {
      const sent = run(handler, { method, origin: ORIGIN });
      assert.equal(sent.headers["Cache-Control"], "no-store");
      assert.equal(sent.headers["X-Content-Type-Options"], "nosniff");
    }
  });

  it("lets reads through from any origin", () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      assert.equal(run(handler, { method, origin: "https://evil.example" }).passedOn, true, method);
      assert.equal(run(handler, { method }).passedOn, true, `${method} without Origin`);
    }
  });

  it("lets writes through only from the app's own origin", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) assert.equal(run(handler, { method, origin: ORIGIN }).passedOn, true, method);
  });

  it("refuses writes from another origin, a look-alike origin, or with no Origin header", () => {
    const cases = ["https://evil.example", "https://flyerrr.example.evil.example", "http://flyerrr.example", `${ORIGIN}/`, "null", undefined];
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      for (const origin of cases) {
        const sent = run(handler, { method, origin });
        assert.equal(sent.passedOn, false, `${method} from ${origin}`);
        assert.equal(sent.status, 403);
        assert.deepEqual(sent.body, { error: "Request origin is not allowed." });
      }
    }
  });
});
