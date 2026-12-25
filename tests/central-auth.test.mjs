// Unit tests for central-login handoff.
// No test framework in this repo: node:test + the TypeScript compiler
// (already a devDependency) transpiles the lib modules to a temp dir.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import ts from "typescript";

const root = new URL("..", import.meta.url).pathname;
const outDir = mkdtempSync(join(tmpdir(), "elso7ab-tests-"));

function transpile(rel, outName) {
  const source = readFileSync(join(root, rel), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const rewritten = outputText.replaceAll("@/lib/room-code", "./room-code.mjs");
  writeFileSync(join(outDir, outName), rewritten);
}

transpile("lib/room-code.ts", "room-code.mjs");
transpile("lib/central-auth.ts", "central-auth.mjs");

const central = await import(join(outDir, "central-auth.mjs"));

const GAME = "https://elso7ab-party-by-m1ckey.vercel.app";

function stubWindow(hash, pathname = "/play", search = "?join=ABC234") {
  let replaced = "";
  globalThis.window = {
    location: { origin: GAME, pathname, search, hash },
    history: { replaceState: (_s, _t, url) => { replaced = url; } },
  };
  return () => replaced;
}

describe("central accounts login", () => {
  it("strips and ignores a legacy fragment session (never adopts it)", () => {
    const replaced = stubWindow("#sb_access_token=A&sb_refresh_token=R");
    assert.equal(central.consumeFragmentHandoff(), null);
    assert.equal(replaced(), "/play?join=ABC234");
    delete globalThis.window;
  });

  it("consumes the token-hash handoff with its claim and strips it all", () => {
    const replaced = stubWindow(
      "#sb_token_hash=HASH123&sb_type=magiclink&sb_dest=https%3A%2F%2Felso7ab-party-by-m1ckey.vercel.app&sb_exp=9999999999&sb_sig=SIG&keep=1"
    );
    assert.deepEqual(central.consumeFragmentHandoff(), {
      kind: "token_hash",
      token_hash: "HASH123",
      type: "magiclink",
      dest: GAME,
      exp: "9999999999",
      sig: "SIG",
    });
    assert.equal(replaced(), "/play?join=ABC234#keep=1");
    delete globalThis.window;
  });

  it("claim params without a token hash are an invalid handoff", () => {
    stubWindow("#sb_dest=x&sb_exp=1&sb_sig=y");
    assert.deepEqual(central.consumeFragmentHandoff(), { kind: "invalid" });
    delete globalThis.window;
  });

  it("ignores landings without a handed-off session", () => {
    stubWindow("#unrelated=1", "/", "");
    assert.equal(central.consumeFragmentHandoff(), null);
    delete globalThis.window;
  });
});

describe("signed handoff claim (local simulation, ephemeral Ed25519 key)", () => {
  const NOW = 1_800_000_000;
  let privateKey;
  let publicKeyB64;

  const b64url = (bytes) => Buffer.from(bytes).toString("base64url");

  async function signedHandoff({ token = "HASH123", dest = GAME, exp = NOW + 300 } = {}) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(token)
    );
    const hex = [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const payload = `v1\n${dest}\n${exp}\n${hex}`;
    const sig = await crypto.subtle.sign(
      { name: "Ed25519" },
      privateKey,
      new TextEncoder().encode(payload)
    );
    return {
      kind: "token_hash",
      token_hash: token,
      type: "magiclink",
      dest,
      exp: String(exp),
      sig: b64url(new Uint8Array(sig)),
    };
  }

  const opts = () => ({ origin: GAME, publicKey: publicKeyB64, nowSeconds: NOW });

  it("setup: generate ephemeral keypair", async () => {
    const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
      "sign",
      "verify",
    ]);
    privateKey = pair.privateKey;
    publicKeyB64 = b64url(
      new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))
    );
    assert.equal(publicKeyB64.length, 43); // 32 raw bytes, base64url
  });

  it("valid claim redeems via verifyOtp exactly once", async () => {
    const calls = [];
    const result = await central.redeemFragmentHandoff(
      await signedHandoff(),
      async (args) => { calls.push(args); return { error: null }; },
      opts()
    );
    assert.deepEqual(result, { ok: true });
    assert.deepEqual(calls, [{ token_hash: "HASH123", type: "magiclink" }]);
  });

  it("claim signed for the public origin verifies on the project host", async () => {
    const handoff = await signedHandoff();
    assert.equal(
      await central.verifyHandoffClaim(handoff, {
        ...opts(),
        origin: "https://elso7ab-party-by-m1ckey-mickeytech12321s-projects.vercel.app",
      }),
      true
    );
  });

  it("wrong dest, expired, tampered token and missing key never call verifyOtp", async () => {
    const cases = [
      // Signed for another game: dest mismatch with own origin.
      [await signedHandoff({ dest: "https://khed3a-by-m1ckey.vercel.app" }), opts()],
      // Expired claim.
      [await signedHandoff({ exp: NOW - 1 }), opts()],
      // Token swapped after signing.
      [{ ...(await signedHandoff()), token_hash: "OTHER_HASH" }, opts()],
      // No verify key configured.
      [await signedHandoff(), { ...opts(), publicKey: null }],
      // Claim fields missing entirely (pre-claim fragment).
      [{ kind: "token_hash", token_hash: "H", type: "magiclink", dest: null, exp: null, sig: null }, opts()],
      // Wrong sb_type.
      [{ ...(await signedHandoff()), type: "recovery" }, opts()],
    ];
    for (const [handoff, options] of cases) {
      let calls = 0;
      const result = await central.redeemFragmentHandoff(
        handoff,
        async () => { calls++; return { error: null }; },
        options
      );
      assert.deepEqual(result, { ok: false, reason: "claim" });
      assert.equal(calls, 0);
    }
  });

  it("verifyOtp error is surfaced as a handoff failure", async () => {
    const result = await central.redeemFragmentHandoff(
      await signedHandoff(),
      async () => ({ error: new Error("otp_expired") }),
      opts()
    );
    assert.deepEqual(result, { ok: false, reason: "verifyOtp" });
  });

  it("retry URL returns to the same room, fragment stripped", () => {
    const url = new URL(
      central.handoffRetryUrl(`${GAME}/play?join=ABC234#sb_token_hash=H&sb_sig=S`)
    );
    assert.equal(url.origin, "https://games-accounts-by-m1ckey.vercel.app");
    assert.equal(url.pathname, "/auth/handoff");
    assert.equal(url.searchParams.get("return_to"), `${GAME}/play?join=ABC234`);
  });
});
