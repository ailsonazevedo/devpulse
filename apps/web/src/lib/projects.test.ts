import { describe, expect, it } from "vitest";
import {
  boardsInputSchema,
  containersByConnection,
  dedupeBy,
  itemInProject,
  projectInputSchema,
  reposInputSchema,
} from "./projects";

describe("projectInputSchema", () => {
  it("valida nome e cor", () => {
    expect(projectInputSchema.parse({ name: "  The Varejão " })).toEqual({ name: "The Varejão" });
    expect(projectInputSchema.safeParse({ name: "" }).success).toBe(false);
    expect(projectInputSchema.safeParse({ name: "x", color: "red" }).success).toBe(false);
    expect(projectInputSchema.parse({ name: "x", color: "#0ea5e9" }).color).toBe("#0ea5e9");
  });
});

describe("repos/boards", () => {
  it("limita quantidade e exige campos", () => {
    expect(reposInputSchema.safeParse({ repos: [{ connectionId: "c", containerId: "", containerName: "x" }] }).success).toBe(false);
    expect(boardsInputSchema.parse({ boards: [] })).toEqual({ boards: [] });
  });

  it("remove duplicatas", () => {
    const rows = [
      { connectionId: "c", containerId: "a" },
      { connectionId: "c", containerId: "a" },
      { connectionId: "d", containerId: "a" },
    ];
    expect(dedupeBy(rows, (r) => `${r.connectionId}\0${r.containerId}`)).toHaveLength(2);
  });
});

describe("itemInProject", () => {
  const scope = containersByConnection([
    { connectionId: "gh", containerId: "Varejao/API" },
    { connectionId: "gl", containerId: "123" },
  ]);

  it("casa por conexão + container, sem diferenciar maiúsculas", () => {
    expect(itemInProject(scope, { connectionId: "gh", container: { id: "varejao/api" } })).toBe(true);
    expect(itemInProject(scope, { connectionId: "gl", container: { id: "123" } })).toBe(true);
  });

  it("não casa container de outra conexão nem fora do projeto", () => {
    expect(itemInProject(scope, { connectionId: "gl", container: { id: "varejao/api" } })).toBe(false);
    expect(itemInProject(scope, { connectionId: "gh", container: { id: "varejao/web" } })).toBe(false);
    expect(itemInProject(scope, { connectionId: "zz", container: { id: "123" } })).toBe(false);
  });
});
