import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * Login do app desktop (DevPulse Desktop), no estilo OAuth "authorization
 * code + PKCE" (RFC 7636, só S256):
 *
 * 1. O app gera `code_verifier`, calcula `code_challenge = b64url(sha256(v))`
 *    e abre no navegador `/desktop/authorize?redirect_uri=devpulse://callback
 *    &state=…&code_challenge=…&code_challenge_method=S256&device=…`.
 * 2. Com a sessão do navegador, o usuário confirma; emitimos um código de uso
 *    único (curta duração) e voltamos para `devpulse://callback?code=…&state=…`.
 * 3. O app troca `code + code_verifier` em `POST /api/desktop/token` por um
 *    token pessoal `dp_…` — que nunca passa pela URL.
 *
 * Este módulo é puro (sem Next/Prisma) para ser testável.
 */

/** Único destino aceito: o esquema registrado pelo app desktop. */
export const DESKTOP_REDIRECT_URIS = ["devpulse://callback"] as const;

/** Validade do código entre o navegador e o app. */
export const DESKTOP_CODE_TTL_MS = 2 * 60 * 1000;

const b64url = /^[A-Za-z0-9_-]+$/;

export const authorizeParamsSchema = z.object({
  redirect_uri: z.enum(DESKTOP_REDIRECT_URIS),
  state: z.string().min(8).max(256).regex(b64url, "state inválido"),
  // sha256 em base64url sem padding = 43 caracteres
  code_challenge: z.string().length(43).regex(b64url, "code_challenge inválido"),
  code_challenge_method: z.literal("S256"),
  device: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => sanitizeDeviceName(v)),
});
export type AuthorizeParams = z.infer<typeof authorizeParamsSchema>;

export const tokenRequestSchema = z.object({
  code: z.string().min(20).max(128).regex(b64url),
  // RFC 7636: 43–128 caracteres do conjunto "unreserved"
  code_verifier: z
    .string()
    .min(43)
    .max(128)
    .regex(/^[A-Za-z0-9._~-]+$/, "code_verifier inválido"),
});

/** Nome do dispositivo só para exibição (lista de tokens). */
export function sanitizeDeviceName(raw: string | undefined): string {
  const clean = (raw ?? "").replace(/[^\p{L}\p{N} ._()-]/gu, "").trim().slice(0, 40);
  return clean || "computador";
}

export function desktopTokenName(deviceName: string): string {
  return `Desktop – ${deviceName}`;
}

export function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export function generateAuthCode(): { code: string; codeHash: string } {
  const code = randomBytes(32).toString("base64url");
  return { code, codeHash: hashCode(code) };
}

/** `code_challenge` S256 de um verifier. */
export function s256(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function verifyPkce(verifier: string, challenge: string): boolean {
  const a = Buffer.from(s256(verifier));
  const b = Buffer.from(challenge);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** URL de volta ao app com o código (e o `state` original, anti-CSRF). */
export function buildCallbackUrl(redirectUri: string, code: string, state: string): string {
  const u = new URL(redirectUri);
  u.searchParams.set("code", code);
  u.searchParams.set("state", state);
  return u.toString();
}

// ─── Troca do código ────────────────────────────────────────────────

export interface StoredCode {
  id: string;
  userId: string;
  codeChallenge: string;
  deviceName: string;
  expiresAt: Date;
  usedAt: Date | null;
}

/** Acesso a dados da troca; a implementação real usa Prisma. */
export interface CodeStore {
  findByHash(codeHash: string): Promise<StoredCode | null>;
  /** Marca como usado se ainda não foi; retorna false se perdeu a corrida. */
  consume(id: string, now: Date): Promise<boolean>;
  createToken(userId: string, name: string): Promise<string>;
}

export type ExchangeResult =
  | { ok: true; token: string; userId: string }
  | { ok: false; error: string };

/**
 * Troca código + verifier por um token pessoal. Falhas respondem com uma
 * mensagem genérica (não revela se o código existe). Um código reapresentado
 * nunca gera um segundo token.
 */
export async function exchangeCode(
  store: CodeStore,
  input: { code: string; codeVerifier: string },
  now: Date = new Date(),
): Promise<ExchangeResult> {
  const invalid = { ok: false as const, error: "código inválido ou expirado" };
  const row = await store.findByHash(hashCode(input.code));
  if (!row || row.usedAt || row.expiresAt.getTime() <= now.getTime()) return invalid;
  if (!verifyPkce(input.codeVerifier, row.codeChallenge)) return invalid;
  if (!(await store.consume(row.id, now))) return invalid;
  const token = await store.createToken(row.userId, desktopTokenName(row.deviceName));
  return { ok: true, token, userId: row.userId };
}

/** Caminho interno seguro para voltar após o login (evita open redirect). */
export function safeCallbackPath(raw: string | undefined | null, fallback = "/feed"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return fallback;
  }
  return raw;
}
