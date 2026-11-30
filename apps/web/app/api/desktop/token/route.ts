import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@devpulse/core";
import { generateApiToken, getBearerToken } from "@/lib/api-auth";
import { type CodeStore, exchangeCode, tokenRequestSchema } from "@/lib/desktop-auth";

const MAX_TOKENS = 20;

const store: CodeStore = {
  findByHash: (codeHash) =>
    prisma.desktopAuthCode.findUnique({
      where: { codeHash },
      select: {
        id: true,
        userId: true,
        codeChallenge: true,
        deviceName: true,
        expiresAt: true,
        usedAt: true,
      },
    }),
  async consume(id, now) {
    // Condicional em usedAt=null: duas trocas simultâneas não geram dois tokens.
    const { count } = await prisma.desktopAuthCode.updateMany({
      where: { id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    return count === 1;
  },
  async createToken(userId, name) {
    const { token, tokenHash, prefix } = generateApiToken();
    await prisma.apiToken.create({ data: { userId, name, tokenHash, prefix } });
    return token;
  },
};

/**
 * Troca o código de /desktop/authorize (+ code_verifier PKCE) por um token
 * pessoal `dp_…`. Sem sessão nem Bearer: o próprio código é a credencial.
 */
export async function POST(req: NextRequest) {
  const parsed = tokenRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "requisição inválida", kind: "input" }, { status: 400 });
  }

  const result = await exchangeCode(store, {
    code: parsed.data.code,
    codeVerifier: parsed.data.code_verifier,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error, kind: "input" }, { status: 400 });
  }

  // Limpeza oportunista: códigos vencidos/usados não servem para nada.
  prisma.desktopAuthCode
    .deleteMany({
      where: { OR: [{ usedAt: { not: null } }, { expiresAt: { lt: new Date() } }] },
    })
    .catch(() => {});

  const [user, count] = await Promise.all([
    prisma.user.findUnique({
      where: { id: result.userId },
      select: { id: true, email: true, name: true, image: true },
    }),
    prisma.apiToken.count({ where: { userId: result.userId } }),
  ]);
  if (count > MAX_TOKENS) {
    // Mantém o limite dos tokens pessoais: descarta os desktop mais antigos.
    const extra = await prisma.apiToken.findMany({
      where: { userId: result.userId, name: { startsWith: "Desktop – " } },
      orderBy: [{ lastUsedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
      take: count - MAX_TOKENS,
      select: { id: true },
    });
    await prisma.apiToken.deleteMany({ where: { id: { in: extra.map((t) => t.id) } } });
  }

  return NextResponse.json(
    { token: result.token, tokenType: "Bearer", user },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Logout do app desktop: revoga o próprio token usado na requisição. */
export async function DELETE() {
  const bearer = await getBearerToken();
  if (!bearer) {
    return NextResponse.json({ error: "não autenticado", kind: "unauthenticated" }, { status: 401 });
  }
  await prisma.apiToken.deleteMany({ where: { id: bearer.id } });
  return NextResponse.json({ ok: true });
}
