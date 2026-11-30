import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@devpulse/core";
import { getUserId } from "@/lib/api-auth";
import { dedupeBy, boardsInputSchema } from "@/lib/projects";
import { getProject, ownedConnectionIds, projectSelect } from "@/lib/projects-store";

/**
 * Substitui a lista de boards do projeto (o client manda o conjunto final).
 * Só aceita conexões do próprio usuário.
 */
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "não autenticado", kind: "unauthenticated" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const parsed = boardsInputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "entrada inválida", kind: "input" }, { status: 400 });
  }
  if (!(await getProject(userId, id))) {
    return NextResponse.json({ error: "projeto não encontrado", kind: "not_found" }, { status: 404 });
  }
  const rows = dedupeBy(parsed.data.boards, (r) => `${r.connectionId}\0${r.boardId}`);
  const owned = await ownedConnectionIds(userId, rows.map((r) => r.connectionId));
  if (rows.some((r) => !owned.has(r.connectionId))) {
    return NextResponse.json({ error: "conexão não encontrada", kind: "input" }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.projectBoard.deleteMany({ where: { projectId: id } }),
    prisma.projectBoard.createMany({
      data: rows.map((r) => ({ projectId: id, connectionId: r.connectionId, boardId: r.boardId, boardName: r.boardName })),
    }),
    prisma.project.update({ where: { id }, data: { updatedAt: new Date() } }),
  ]);
  const project = await prisma.project.findUnique({ where: { id }, select: projectSelect });
  return NextResponse.json({ project });
}
