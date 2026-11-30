"use client";

import { useActionState, useEffect } from "react";
import { approveDesktop, type ApproveState } from "./actions";

export function ApproveForm({ params }: { params: Record<string, string> }) {
  const [state, action, pending] = useActionState<ApproveState, FormData>(approveDesktop, {
    status: "idle",
  });

  useEffect(() => {
    if (state.status === "approved") window.location.href = state.url;
  }, [state]);

  if (state.status === "approved") {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p className="font-medium">Pronto! Volte para o DevPulse Desktop.</p>
        <p className="text-neutral-500">
          Se o app não abriu sozinho,{" "}
          <a href={state.url} className="underline">
            clique aqui
          </a>
          . O link vale por 2 minutos. Depois disso, você pode fechar esta aba.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      {Object.entries(params).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {state.status === "error" && <p className="text-sm text-red-500">{state.message}</p>}
      <button type="submit" className="btn-primary w-full" disabled={pending}>
        {pending ? "Autorizando…" : "Autorizar"}
      </button>
      <a href="/feed" className="btn-ghost w-full">
        Cancelar
      </a>
    </form>
  );
}
