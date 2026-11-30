import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { env } from "@/env";
import { bindUserToState, verifyTicket } from "@/lib/desktop-oauth";
import { buildAuthorizeUrl, isOAuthConfigured } from "@/lib/oauth";
import { parseProvider } from "@/lib/provider-param";

const cookieOpts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 600,
};

/**
 * Inicia o OAuth do provedor. Na web usa a sessão; vindo do app desktop
 * (`?ticket=`), o usuário vem do ticket assinado e vai num cookie amarrado ao
 * `state` até o callback.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider: raw } = await ctx.params;
  const provider = parseProvider(raw);
  if (!provider) {
    return NextResponse.json({ error: "provider inválido" }, { status: 400 });
  }

  const ticket = req.nextUrl.searchParams.get("ticket");
  let desktopUserId: string | null = null;
  if (ticket) {
    desktopUserId = verifyTicket(env.AUTH_SECRET, ticket, raw)?.userId ?? null;
    if (!desktopUserId) {
      return NextResponse.redirect(new URL("/desktop/connected?error=link_expirado", req.url));
    }
  } else {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.redirect(new URL("/login", req.url));
  }

  if (!isOAuthConfigured(provider)) {
    const to = desktopUserId ? `/desktop/connected?error=oauth_nao_configurado` : `/connections?error=oauth_nao_configurado_${raw}`;
    return NextResponse.redirect(new URL(to, req.url));
  }

  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(buildAuthorizeUrl(provider, state));
  // state em cookie httpOnly p/ validar CSRF no callback
  res.cookies.set(`oauth_state_${raw}`, state, cookieOpts);
  if (desktopUserId) {
    res.cookies.set(`oauth_desktop_${raw}`, bindUserToState(env.AUTH_SECRET, desktopUserId, state), cookieOpts);
  } else {
    res.cookies.delete(`oauth_desktop_${raw}`);
  }
  return res;
}
