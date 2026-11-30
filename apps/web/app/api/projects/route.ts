import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@devpulse/core";
import { getUserId } from "@/lib/api-auth";
import { MAX_PROJECTS, projectInputSchema } from "@/lib/projects";
import { isUniqueViolation, listProjects, projectSelect } from "@/lib/projects-store";

const unauth = () => NextResponse.json({ error: "não autenticado", kind: "unauthenticated" }, { status: 401 });

/** Projetos do usuário com repos e boards. Aceita token pessoal. */
export async function GET() {
  const userId = await getUserId();
  if (!userId) return unauth();
  return NextResponse.json({ projects: await listProjects(userId) });
}

export async function POST(req: NextRequest) {
  const userId = await getUserId();
  if (!userId) return unauth();
  const parsed = projectInputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "entrada inválida", kind: "input" }, { status: 400 });
  }
  if ((await prisma.project.count({ where: { userId } })) >= MAX_PROJECTS) {
    return NextResponse.json({ error: `limite de ${MAX_PROJECTS} projetos atingido`, kind: "input" }, { status: 400 });
  }
  try {
    const project = await prisma.project.create({
      data: { userId, name: parsed.data.name, color: parsed.data.color ?? null },
      select: projectSelect,
    });
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return NextResponse.json({ error: "já existe um projeto com esse nome", kind: "input" }, { status: 400 });
    }
    throw err;
  }
}
