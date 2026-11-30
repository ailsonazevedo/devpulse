import { LogoMark } from "@/components/icons";
import { OpenApp } from "./OpenApp";

const ERRORS: Record<string, string> = {
  link_expirado: "O link expirou. Tente conectar de novo pelo app.",
  state_invalido: "A autorização não pôde ser validada. Tente de novo pelo app.",
  oauth_nao_configurado: "O OAuth deste provedor não está configurado no servidor. Use um token (PAT) no app.",
};

/** Fim do OAuth iniciado pelo app desktop: volta para o app por deep link. */
export default async function DesktopConnectedPage({
  searchParams,
}: {
  searchParams: Promise<{ provider?: string; connected?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const ok = Boolean(sp.connected) && !sp.error;
  const provider = (sp.provider ?? sp.connected ?? "").replace(/[^a-z]/g, "");
  const target = `devpulse://connected?${new URLSearchParams(ok ? { provider } : { error: "1" }).toString()}`;
  const message = sp.error ? (ERRORS[sp.error] ?? sp.error) : null;

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card flex w-full max-w-sm flex-col items-center gap-4 p-6 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">
          <LogoMark className="h-7 w-7" />
        </span>
        {ok ? (
          <>
            <h1 className="text-lg font-semibold">Conta conectada!</h1>
            <p className="text-sm text-neutral-500">Volte para o DevPulse Desktop. A sincronização já começou.</p>
          </>
        ) : (
          <>
            <h1 className="text-lg font-semibold">Não foi possível conectar</h1>
            <p className="text-sm text-red-500">{message ?? "Erro desconhecido."}</p>
          </>
        )}
        <OpenApp href={target} />
      </div>
    </main>
  );
}
