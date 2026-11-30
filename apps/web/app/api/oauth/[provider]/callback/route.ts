import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { exchangeCode } from "@/lib/oauth";
import { upsertConnection } from "@/lib/connections";
import { parseProvider } from "@/lib/provider-param";
import { env } from "@/env";
import { userFromBinding } from "@/lib/desktop-oauth";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ provider: string }> },
) {
  const { provider: raw } = await ctx.params;
  const provider = parseProvider(raw);
  if (!provider) {
    return NextResponse.json({ error: "provider inválido" }, { status: 400 });
  }

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expectedState = req.cookies.get(`oauth_state_${raw}`)?.value;

  // Fluxo do app desktop: usuário vem do cookie amarrado a este state.
  const desktopUserId = state ? userFromBinding(env.AUTH_SECRET, req.cookies.get(`oauth_desktop_${raw}`)?.value, state) : null;
  const done = (query: string) => {
    const to = desktopUserId ? `/desktop/connected?provider=${raw}&${query}` : `/connections?${query}`;
    const res = NextResponse.redirect(new URL(to, req.url));
    res.cookies.delete(`oauth_state_${raw}`);
    res.cookies.delete(`oauth_desktop_${raw}`);
    return res;
  };

  if (!code || !state || !expectedState || state !== expectedState) {
    return done("error=state_invalido");
  }

  let userId = desktopUserId;
  if (!userId) {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.redirect(new URL("/login", req.url));
    userId = session.user.id;
  }

  try {
    const tokens = await exchangeCode(provider, code);
    await upsertConnection({
      userId,
      provider,
      authMethod: "OAUTH",
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      tokenExpiresAt: tokens.expiresAt,
      scopes: tokens.scopes,
    });
    return done("connected=" + raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "erro";
    return done(`error=${encodeURIComponent(msg)}`);
  }
}
