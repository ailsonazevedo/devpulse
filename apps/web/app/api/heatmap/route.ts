import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getUserId } from "@/lib/api-auth";
import {
  getConnectedProviders,
  getContributionYears,
  getHeatmap,
  getStats,
} from "@/lib/queries";

const Query = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

/**
 * Dados do heatmap em JSON (mesma fonte da página /heatmap). Sem `year`,
 * últimos 365 dias. Aceita token pessoal.
 */
export async function GET(req: NextRequest) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "não autenticado", kind: "unauthenticated" }, { status: 401 });
  }
  const parsed = Query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) {
    return NextResponse.json({ error: "ano inválido", kind: "input" }, { status: 400 });
  }

  const years = await getContributionYears(userId);
  const year = parsed.data.year && years.includes(parsed.data.year) ? parsed.data.year : undefined;
  const [days, stats, providers] = await Promise.all([
    getHeatmap(userId, { year }),
    getStats(userId),
    getConnectedProviders(userId),
  ]);
  return NextResponse.json({ year: year ?? null, years, days, stats, providers });
}
