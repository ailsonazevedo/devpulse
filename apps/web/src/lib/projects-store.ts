import { prisma } from "@devpulse/core";

/** Projeto com repos e boards, no formato da API. */
export const projectSelect = {
  id: true,
  name: true,
  color: true,
  createdAt: true,
  updatedAt: true,
  repos: {
    select: { connectionId: true, containerId: true, containerName: true },
    orderBy: { containerName: "asc" as const },
  },
  boards: {
    select: { connectionId: true, boardId: true, boardName: true },
    orderBy: { boardName: "asc" as const },
  },
};

export function listProjects(userId: string) {
  return prisma.project.findMany({ where: { userId }, orderBy: { name: "asc" }, select: projectSelect });
}

export function getProject(userId: string, id: string) {
  return prisma.project.findFirst({ where: { id, userId }, select: projectSelect });
}

/** Ids das conexões do usuário entre `ids` (as demais não pertencem a ele). */
export async function ownedConnectionIds(userId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await prisma.providerConnection.findMany({
    where: { userId, id: { in: [...new Set(ids)] } },
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
}

/** Nome duplicado no mesmo usuário (constraint @@unique([userId, name])). */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";
}
