import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@devpulse/core";
import { clearConnectionCache } from "@devpulse/core/work";
import { getConnectionsUserId } from "@/lib/api-auth";

/** Desconecta: apaga tokens + atividades da conexão (isolado por userId). */
export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const userId = await getConnectionsUserId();
  if (!userId) {
    return NextResponse.json({ error: "não autenticado", kind: "unauthenticated" }, { status: 401 });
  }
  const { id } = await ctx.params;

  // garante ownership antes de apagar
  const result = await prisma.providerConnection.deleteMany({
    where: { id, userId },
  });
  if (result.count === 0) {
    return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  }
  await clearConnectionCache(id);
  return NextResponse.json({ ok: true });
}
