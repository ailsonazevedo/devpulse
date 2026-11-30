import { NextResponse } from "next/server";
import { prisma } from "@devpulse/core";
import { getUserId } from "@/lib/api-auth";

/** Usuário autenticado (sessão ou token). O desktop usa para validar o token. */
export async function GET() {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "não autenticado", kind: "unauthenticated" }, { status: 401 });
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, image: true },
  });
  if (!user) {
    return NextResponse.json({ error: "não autenticado", kind: "unauthenticated" }, { status: 401 });
  }
  return NextResponse.json({ user });
}
