import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * OAuth de provedores iniciado pelo app desktop.
 *
 * O app (autenticado por token desktop) pede um *ticket*: um valor assinado
 * (HMAC com AUTH_SECRET) que amarra usuário + provedor e vale 2 minutos. O
 * navegador abre `/api/oauth/<p>/start?ticket=…`, e o start grava o usuário
 * num cookie assinado e amarrado ao `state` do OAuth. Assim o callback liga a
 * conexão ao usuário do APP, mesmo que o navegador esteja logado em outra
 * conta (ou em nenhuma). Puro: recebe o segredo por parâmetro.
 */

export const TICKET_TTL_MS = 2 * 60 * 1000;

function sign(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** `v1.<userId>.<provider>.<expMs>.<sig>` (userId é cuid: sem pontos). */
export function createTicket(secret: string, userId: string, provider: string, now = Date.now()): string {
  const body = ["v1", userId, provider, String(now + TICKET_TTL_MS)].join(".");
  return `${body}.${sign(secret, `ticket:${body}`)}`;
}

export function verifyTicket(
  secret: string,
  ticket: string,
  provider: string,
  now = Date.now(),
): { userId: string } | null {
  const parts = ticket.split(".");
  if (parts.length !== 5 || parts[0] !== "v1") return null;
  const [, userId, prov, exp, sig] = parts as [string, string, string, string, string];
  if (!safeEqual(sig, sign(secret, `ticket:${parts.slice(0, 4).join(".")}`))) return null;
  if (prov !== provider || !userId || !(Number(exp) > now)) return null;
  return { userId };
}

/** Cookie do start → callback: usuário amarrado ao `state` daquele fluxo. */
export function bindUserToState(secret: string, userId: string, state: string): string {
  return `${userId}.${sign(secret, `bind:${userId}:${state}`)}`;
}

export function userFromBinding(secret: string, cookie: string | undefined, state: string): string | null {
  if (!cookie) return null;
  const i = cookie.lastIndexOf(".");
  if (i <= 0) return null;
  const userId = cookie.slice(0, i);
  return safeEqual(cookie.slice(i + 1), sign(secret, `bind:${userId}:${state}`)) ? userId : null;
}
