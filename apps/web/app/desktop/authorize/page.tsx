import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LogoMark } from "@/components/icons";
import { authorizeParamsSchema } from "@/lib/desktop-auth";
import { ApproveForm } from "./ApproveForm";

export const dynamic = "force-dynamic";

/**
 * Tela aberta pelo app desktop no navegador para conectar a conta
 * (authorization code + PKCE; ver src/lib/desktop-auth.ts).
 */
export default async function DesktopAuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const flat = Object.fromEntries(
    Object.entries(raw).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])),
  );
  const parsed = authorizeParamsSchema.safeParse(flat);

  const session = await auth();
  if (!session?.user?.id) {
    const self = `/desktop/authorize?${new URLSearchParams(flat).toString()}`;
    redirect(`/login?callbackUrl=${encodeURIComponent(self)}`);
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">
            <LogoMark className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-bold tracking-tight">DevPulse Desktop</h1>
        </div>
        <div className="card flex flex-col gap-4 p-5">
          {parsed.success ? (
            <>
              <p className="text-sm">
                Conectar o app em <strong>{parsed.data.device}</strong> à conta{" "}
                <strong>{session.user.email}</strong>?
              </p>
              <p className="text-xs text-neutral-500">
                O app poderá ler suas atividades, heatmap e tarefas, e agir nas tarefas em
                seu nome. Você pode revogar o acesso a qualquer momento em Conexões → Tokens.
              </p>
              <ApproveForm
                params={{
                  redirect_uri: parsed.data.redirect_uri,
                  state: parsed.data.state,
                  code_challenge: parsed.data.code_challenge,
                  code_challenge_method: parsed.data.code_challenge_method,
                  device: parsed.data.device,
                }}
              />
            </>
          ) : (
            <p className="text-sm text-red-500">
              Pedido de autorização inválido. Inicie o login novamente pelo app desktop.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
