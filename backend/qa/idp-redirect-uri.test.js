import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  allowedFrontendOrigins,
  getRequestRedirects,
  resolveFinalFrontendBase,
} from "../controllers/auth.controller.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const envText = fs.readFileSync(path.resolve(here, "../.env"), "utf8");

function envValue(name) {
  const match = envText.match(new RegExp(`^${name}=([^\\r\\n]*)`, "m"));
  return match ? match[1].trim() : undefined;
}

const isIpLiteral = (hostname) => /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);

test("OIDC redirect_uri configured in .env uses a hostname (IDP WAF forbids IP literals)", () => {
  const redirectUri = envValue("OIDC_REDIRECT_URI");
  assert.ok(redirectUri, "OIDC_REDIRECT_URI must be configured");
  const url = new URL(redirectUri);
  assert.equal(isIpLiteral(url.hostname), false, `redirect_uri cannot be an IP: ${redirectUri}`);
  assert.equal(redirectUri, "https://localhost:8000/api/auth/callback");
  assert.equal(envValue("OIDC_LOGIN_REDIRECT_URI"), "https://localhost:5173/auth/callback");
  assert.equal(envValue("OIDC_POST_LOGOUT_REDIRECT_URI"), "https://localhost:5173/");
});

test("getRequestRedirects always returns configured hostname URIs", () => {
  const redirects = getRequestRedirects({ get: () => "127.0.0.1:8000" });
  assert.equal(redirects.redirectUri, envValue("OIDC_REDIRECT_URI"));
  assert.equal(redirects.loginRedirectUri, envValue("OIDC_LOGIN_REDIRECT_URI"));
  assert.equal(redirects.postLogoutRedirectUri, envValue("OIDC_POST_LOGOUT_REDIRECT_URI"));
  assert.equal(isIpLiteral(new URL(redirects.redirectUri).hostname), false);
});

test("final frontend origin preserves allowlisted origins and rejects others", () => {
  const allowed = allowedFrontendOrigins();
  assert.ok(allowed.includes("https://localhost:5173"));
  assert.ok(allowed.includes("https://192.168.5.248:5173"));

  assert.equal(
    resolveFinalFrontendBase("https://192.168.5.248:5173", "https://localhost:5173/auth/callback"),
    "https://192.168.5.248:5173",
  );
  assert.equal(
    resolveFinalFrontendBase("https://localhost:5173", "https://localhost:5173/auth/callback"),
    "https://localhost:5173",
  );
  assert.equal(
    resolveFinalFrontendBase("https://evil.example", "https://localhost:5173/auth/callback"),
    "https://localhost:5173",
  );
  assert.equal(
    resolveFinalFrontendBase(null, "https://localhost:5173/auth/callback"),
    "https://localhost:5173",
  );
});
