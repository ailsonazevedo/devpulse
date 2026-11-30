import { NextResponse, type NextRequest } from "next/server";
import { getBearerToken } from "@/lib/api-auth";
import { createTicket } from "@/lib/desktop-oauth";
import { isOAuthConfigured } from "@/lib/oauth";
import { parseProvider } from "@/lib/provider-param";
import { env } from "@/env";

/**
 * App desktop pede o link para conectar um provedor via OAuth. Só token
 * desktop. Devolve a URL que o app abre no navegador (ver desktop-oauth.ts).
 */
export async function POST(_req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const bearer = await getBearerToken();
  if (!bearer || bearer.kind !== "desktop") {
    return NextResponse.json({ error: "não autenticado", kind: "unauthenticated" }, { status: 401 });
  }
  const { provider: raw } = await ctx.params;
  const provider = parseProvider(raw);
  if (!provider) return NextResponse.json({ error: "provedor inválido", kind: "input" }, { status: 400 });
  if (!isOAuthConfigured(provider)) {
    return NextResponse.json({ error: "OAuth deste provedor não está configurado no servidor. Use um token (PAT).", kind: "input" }, { status: 400 });
  }
  const slug = provider.toLowerCase();
  const ticket = createTicket(env.AUTH_SECRET, bearer.userId, slug);
  const url = new URL(`/api/oauth/${slug}/start`, env.AUTH_URL);
  url.searchParams.set("ticket", ticket);
  return NextResponse.json({ url: url.toString() }, { headers: { "Cache-Control": "no-store" } });
}
