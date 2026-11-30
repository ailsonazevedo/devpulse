import { describe, expect, it } from "vitest";
import { bindUserToState, createTicket, TICKET_TTL_MS, userFromBinding, verifyTicket } from "./desktop-oauth";

const S = "segredo-de-teste";
const now = 1_800_000_000_000;

describe("ticket", () => {
  it("vale para o provedor e o prazo certos", () => {
    const t = createTicket(S, "cuser1", "github", now);
    expect(verifyTicket(S, t, "github", now + 1000)).toEqual({ userId: "cuser1" });
  });

  it("rejeita expirado, outro provedor, outro segredo e adulterado", () => {
    const t = createTicket(S, "cuser1", "github", now);
    expect(verifyTicket(S, t, "github", now + TICKET_TTL_MS)).toBeNull();
    expect(verifyTicket(S, t, "gitlab", now)).toBeNull();
    expect(verifyTicket("outro", t, "github", now)).toBeNull();
    expect(verifyTicket(S, t.replace("cuser1", "cuser2"), "github", now)).toBeNull();
    expect(verifyTicket(S, "lixo", "github", now)).toBeNull();
  });
});

describe("binding do state", () => {
  it("devolve o usuário só para o mesmo state", () => {
    const c = bindUserToState(S, "cuser1", "state-a");
    expect(userFromBinding(S, c, "state-a")).toBe("cuser1");
    expect(userFromBinding(S, c, "state-b")).toBeNull();
    expect(userFromBinding(S, c.replace("cuser1", "cuser2"), "state-a")).toBeNull();
    expect(userFromBinding(S, undefined, "state-a")).toBeNull();
  });
});
