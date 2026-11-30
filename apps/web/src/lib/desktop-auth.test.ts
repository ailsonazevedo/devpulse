import { describe, expect, it } from "vitest";
import {
  authorizeParamsSchema,
  buildCallbackUrl,
  type CodeStore,
  exchangeCode,
  generateAuthCode,
  hashCode,
  s256,
  safeCallbackPath,
  sanitizeDeviceName,
  type StoredCode,
  verifyPkce,
} from "./desktop-auth";

// Vetor do apêndice B da RFC 7636.
const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

describe("PKCE", () => {
  it("calcula S256 conforme a RFC 7636", () => {
    expect(s256(VERIFIER)).toBe(CHALLENGE);
    expect(verifyPkce(VERIFIER, CHALLENGE)).toBe(true);
  });

  it("rejeita verifier errado", () => {
    expect(verifyPkce(VERIFIER + "x", CHALLENGE)).toBe(false);
    expect(verifyPkce(VERIFIER, "curto")).toBe(false);
  });
});

describe("authorizeParamsSchema", () => {
  const base = {
    redirect_uri: "devpulse://callback",
    state: "abcdefgh12345678",
    code_challenge: CHALLENGE,
    code_challenge_method: "S256",
  };

  it("aceita parâmetros válidos e normaliza o device", () => {
    const r = authorizeParamsSchema.parse({ ...base, device: "MacBook <script>" });
    expect(r.device).toBe("MacBook script");
    expect(authorizeParamsSchema.parse(base).device).toBe("computador");
  });

  it.each([
    ["redirect fora da allowlist", { redirect_uri: "https://evil.example/cb" }],
    ["método plain", { code_challenge_method: "plain" }],
    ["challenge curto", { code_challenge: "abc" }],
    ["state curto", { state: "x" }],
  ])("rejeita %s", (_label, patch) => {
    expect(authorizeParamsSchema.safeParse({ ...base, ...patch }).success).toBe(false);
  });
});

describe("buildCallbackUrl", () => {
  it("anexa code e state", () => {
    const u = new URL(buildCallbackUrl("devpulse://callback", "C0DE", "st&te"));
    expect(u.protocol).toBe("devpulse:");
    expect(u.searchParams.get("code")).toBe("C0DE");
    expect(u.searchParams.get("state")).toBe("st&te");
  });
});

describe("sanitizeDeviceName", () => {
  it("limita tamanho e caracteres", () => {
    expect(sanitizeDeviceName("a".repeat(80))).toHaveLength(40);
    expect(sanitizeDeviceName("  ")).toBe("computador");
    expect(sanitizeDeviceName("Notebook do João (trabalho)")).toBe("Notebook do João (trabalho)");
  });
});

describe("safeCallbackPath", () => {
  it.each([
    [undefined, "/feed"],
    ["/desktop/authorize?x=1", "/desktop/authorize?x=1"],
    ["//evil.example", "/feed"],
    ["https://evil.example", "/feed"],
    ["/\\evil.example", "/feed"],
  ])("%s → %s", (raw, expected) => {
    expect(safeCallbackPath(raw)).toBe(expected);
  });
});

function memoryStore(row: StoredCode | null) {
  const tokens: { userId: string; name: string }[] = [];
  const store: CodeStore = {
    async findByHash() {
      return row;
    },
    async consume(id, now) {
      if (!row || row.id !== id || row.usedAt) return false;
      row.usedAt = now;
      return true;
    },
    async createToken(userId, name) {
      tokens.push({ userId, name });
      return `dp_token${tokens.length}`;
    },
  };
  return { store, tokens };
}

describe("exchangeCode", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  const fresh = (): StoredCode => ({
    id: "c1",
    userId: "u1",
    codeChallenge: CHALLENGE,
    deviceName: "MacBook",
    expiresAt: new Date(now.getTime() + 60_000),
    usedAt: null,
  });

  it("troca código válido por token, uma única vez", async () => {
    const { store, tokens } = memoryStore(fresh());
    const first = await exchangeCode(store, { code: "x", codeVerifier: VERIFIER }, now);
    expect(first).toEqual({ ok: true, token: "dp_token1", userId: "u1" });
    expect(tokens).toEqual([{ userId: "u1", name: "Desktop – MacBook" }]);

    const again = await exchangeCode(store, { code: "x", codeVerifier: VERIFIER }, now);
    expect(again.ok).toBe(false);
    expect(tokens).toHaveLength(1);
  });

  it("rejeita código expirado", async () => {
    const { store, tokens } = memoryStore({ ...fresh(), expiresAt: now });
    expect((await exchangeCode(store, { code: "x", codeVerifier: VERIFIER }, now)).ok).toBe(false);
    expect(tokens).toHaveLength(0);
  });

  it("rejeita verifier errado sem consumir o código", async () => {
    const row = fresh();
    const { store, tokens } = memoryStore(row);
    const wrong = "a".repeat(43);
    expect((await exchangeCode(store, { code: "x", codeVerifier: wrong }, now)).ok).toBe(false);
    expect(row.usedAt).toBeNull();
    expect(tokens).toHaveLength(0);
  });

  it("rejeita código inexistente", async () => {
    const { store } = memoryStore(null);
    expect((await exchangeCode(store, { code: "x", codeVerifier: VERIFIER }, now)).ok).toBe(false);
  });
});

describe("generateAuthCode", () => {
  it("gera códigos distintos e guarda só o hash", () => {
    const a = generateAuthCode();
    const b = generateAuthCode();
    expect(a.code).not.toBe(b.code);
    expect(a.codeHash).toBe(hashCode(a.code));
    expect(a.codeHash).not.toContain(a.code);
  });
});
