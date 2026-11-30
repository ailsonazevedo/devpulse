import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getConnectionsUserId, getUserId } from "@/lib/api-auth";
import { isOAuthConfigured } from "@/lib/oauth";
import { upsertConnection } from "@/lib/connections";
import { getConnections } from "@/lib/queries";

const bodySchema = z
  .object({
    provider: z.enum(["GITHUB", "GITLAB", "AZURE"]),
    token: z.string().min(10),
    baseUrl: z
      .string()
      .url()
      .optional()
      .or(z.literal(""))
      .transform((v) => (v ? v : undefined)),
  })
  // Azure DevOps é scoped por organização: a base URL (ex.:
  // https://dev.azure.com/sua-org) é obrigatória.
  .refine((b) => b.provider !== "AZURE" || Boolean(b.baseUrl), {
    message: "Azure DevOps exige a URL da organização (ex.: https://dev.azure.com/sua-org)",
    path: ["baseUrl"],
  });

/** Conexões do usuário, sem segredos. Aceita token pessoal (app desktop). */
export async function GET() {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "não autenticado", kind: "unauthenticated" }, { status: 401 });
  }
  return NextResponse.json({
    connections: await getConnections(userId),
    // quais provedores têm OAuth configurado neste servidor
    oauth: { GITHUB: isOAuthConfigured("GITHUB"), GITLAB: isOAuthConfigured("GITLAB"), AZURE: isOAuthConfigured("AZURE") },
  });
}

/** Conecta um provedor via Personal Access Token (inclui self-hosted via baseUrl). */
export async function POST(req: NextRequest) {
  const userId = await getConnectionsUserId();
  if (!userId) {
    return NextResponse.json({ error: "não autenticado", kind: "unauthenticated" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "payload inválido", kind: "input", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const conn = await upsertConnection({
      userId,
      provider: parsed.data.provider,
      authMethod: "PAT",
      accessToken: parsed.data.token,
      baseUrl: parsed.data.baseUrl ?? null,
    });
    return NextResponse.json({
      id: conn.id,
      provider: conn.provider,
      login: conn.externalLogin,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "erro ao validar token";
    return NextResponse.json({ error: msg, kind: "input" }, { status: 400 });
  }
}
