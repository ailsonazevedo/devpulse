import { z } from "zod";

/**
 * Projetos do usuário: agrupam repositórios/projetos (containers) e boards de
 * várias conexões. Módulo puro (sem Prisma/Next) para ser testável; o acesso
 * ao banco fica em `projects-store.ts`.
 */

export const MAX_PROJECTS = 50;
export const MAX_REPOS = 100;
export const MAX_BOARDS = 30;

export const projectInputSchema = z.object({
  name: z.string().trim().min(1, "informe o nome").max(60, "nome longo demais"),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "cor inválida")
    .nullable()
    .optional(),
});

export const projectPatchSchema = projectInputSchema.partial();

const id = z.string().trim().min(1).max(300);

export const reposInputSchema = z.object({
  repos: z
    .array(z.object({ connectionId: id, containerId: id, containerName: z.string().trim().min(1).max(300) }))
    .max(MAX_REPOS, `no máximo ${MAX_REPOS} repositórios`),
});

export const boardsInputSchema = z.object({
  boards: z
    .array(z.object({ connectionId: id, boardId: id, boardName: z.string().trim().min(1).max(300) }))
    .max(MAX_BOARDS, `no máximo ${MAX_BOARDS} boards`),
});

/** Remove duplicatas (mesma conexão + id), mantendo a primeira. */
export function dedupeBy<T>(rows: T[], key: (r: T) => string): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const k = key(r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Ids de container comparáveis: GitHub usa `owner/repo`, que não diferencia
 * maiúsculas; GitLab (id numérico) e Azure (nome do projeto) ficam iguais
 * em minúsculas também.
 */
export function normalizeContainerId(id: string): string {
  return id.trim().toLowerCase();
}

/** Por conexão, os containers do projeto (para filtrar a lista de tarefas). */
export function containersByConnection(
  repos: { connectionId: string; containerId: string }[],
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const r of repos) {
    const set = map.get(r.connectionId) ?? new Set<string>();
    set.add(normalizeContainerId(r.containerId));
    map.set(r.connectionId, set);
  }
  return map;
}

export function itemInProject(
  scope: Map<string, Set<string>>,
  item: { connectionId: string; container: { id: string } },
): boolean {
  return scope.get(item.connectionId)?.has(normalizeContainerId(item.container.id)) ?? false;
}
