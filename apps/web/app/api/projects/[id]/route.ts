import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@devpulse/core";
import { getUserId } from "@/lib/api-auth";
import { projectPatchSchema } from "@/lib/projects";
import { getProject, isUniqueViolation, projectSelect } from "@/lib/projects-store";

type Ctx = { params: Promise<{ id: string }> };

const unauth = () => NextResponse.json({ error: "não autenticado", kind: "unauthenticated" }, { status: 401 });
const notFound = () => NextResponse.json({ error: "projeto não encontrado", kind: "not_found" }, { status: 404 });

export async function GET(_req: NextRequest, ctx: Ctx) {
  const userId = await getUserId();
  if (!userId) return unauth();
  const project = await getProject(userId, (await ctx.params).id);
  return project ? NextResponse.json({ project }) : notFound();
}

/** Renomeia / muda a cor. */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const userId = await getUserId();
  if (!userId) return unauth();
  const { id } = await ctx.params;
  const parsed = projectPatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "entrada inválida", kind: "input" }, { status: 400 });
  }
  if (!(await getProject(userId, id))) return notFound();
  try {
    const project = await prisma.project.update({ where: { id }, data: parsed.data, select: projectSelect });
    return NextResponse.json({ project });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return NextResponse.json({ error: "já existe um projeto com esse nome", kind: "input" }, { status: 400 });
    }
    throw err;
  }
}

/** Exclui o projeto (só a organização; nada muda nos provedores). */
export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const userId = await getUserId();
  if (!userId) return unauth();
  const { count } = await prisma.project.deleteMany({ where: { id: (await ctx.params).id, userId } });
  return count ? NextResponse.json({ ok: true }) : notFound();
}
