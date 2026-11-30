"use server";

import { prisma } from "@devpulse/core";
import { auth } from "@/auth";
import {
  authorizeParamsSchema,
  buildCallbackUrl,
  DESKTOP_CODE_TTL_MS,
  generateAuthCode,
} from "@/lib/desktop-auth";

export type ApproveState =
  | { status: "idle" }
  | { status: "approved"; url: string }
  | { status: "error"; message: string };

/**
 * Emite o código de uso único para o app desktop. Os parâmetros chegam do
 * formulário (controlados pelo cliente), então são validados de novo aqui.
 * Server actions já checam Origin, o que impede disparo cross-site.
 */
export async function approveDesktop(
  _prev: ApproveState,
  formData: FormData,
): Promise<ApproveState> {
  const session = await auth();
  if (!session?.user?.id) {
    return { status: "error", message: "Sessão expirada. Recarregue a página e entre de novo." };
  }
  const parsed = authorizeParamsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { status: "error", message: "Pedido de autorização inválido. Tente pelo app de novo." };
  }
  const p = parsed.data;
  const { code, codeHash } = generateAuthCode();
  await prisma.desktopAuthCode.create({
    data: {
      userId: session.user.id,
      codeHash,
      codeChallenge: p.code_challenge,
      deviceName: p.device,
      expiresAt: new Date(Date.now() + DESKTOP_CODE_TTL_MS),
    },
  });
  return { status: "approved", url: buildCallbackUrl(p.redirect_uri, code, p.state) };
}
