import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { prisma } from "@devpulse/core";
import { auth } from "@/auth";

/** Prefixo dos tokens pessoais; facilita reconhecer um token vazado. */
export const API_TOKEN_PREFIX = "dp_";

export function hashApiToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Gera um token novo. Só o hash e o prefixo vão para o banco. */
export function generateApiToken(): { token: string; tokenHash: string; prefix: string } {
  const token = API_TOKEN_PREFIX + randomBytes(32).toString("base64url");
  return { token, tokenHash: hashApiToken(token), prefix: token.slice(0, 10) };
}

/**
 * Token pessoal do header `Authorization: Bearer dp_…`.
 * - `undefined`: sem header (cabe cair para a sessão);
 * - `null`: header presente mas inválido/revogado.
 */
export async function getBearerToken(): Promise<{ id: string; userId: string; kind: string } | null | undefined> {
  const header = (await headers()).get("authorization");
  if (!header) return undefined;
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  const token = match?.[1];
  if (!token?.startsWith(API_TOKEN_PREFIX)) return null;
  const row = await prisma.apiToken.findUnique({
    where: { tokenHash: hashApiToken(token) },
    select: { id: true, userId: true, kind: true },
  });
  if (!row) return null;
  // fire-and-forget: não atrasa a requisição
  prisma.apiToken
    .update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {});
  return row;
}

/**
 * Usuário da requisição: `Authorization: Bearer dp_…` (token pessoal, usado
 * pelo MCP do Claude Code e pelo app desktop) ou, sem header, a sessão do
 * navegador. Um Bearer inválido NÃO cai para a sessão — responde como não
 * autenticado.
 *
 * Use só em rotas liberadas para tokens (tarefas, leitura de atividade,
 * heatmap e listagem de conexões); criar/remover conexões e OAuth continuam
 * exigindo a sessão via `auth()`.
 */
export async function getUserId(): Promise<string | null> {
  const bearer = await getBearerToken();
  if (bearer !== undefined) return bearer?.userId ?? null;
  const session = await auth();
  return session?.user?.id ?? null;
}

/**
 * Usuário que pode GERENCIAR conexões (criar via PAT/OAuth, desconectar,
 * ressincronizar): sessão do navegador ou token do app desktop. Tokens
 * pessoais (MCP) ficam de fora, para um agente não mexer em credenciais.
 */
export async function getConnectionsUserId(): Promise<string | null> {
  const bearer = await getBearerToken();
  if (bearer !== undefined) return bearer?.kind === "desktop" ? bearer.userId : null;
  const session = await auth();
  return session?.user?.id ?? null;
}
