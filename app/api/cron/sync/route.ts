import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/session";
import { syncAll } from "@/lib/sync";

export const maxDuration = 300;

// Chamado pelo cron da Vercel (vercel.json). A Vercel envia
// "Authorization: Bearer <CRON_SECRET>" quando essa variável existe no projeto.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  const results = await syncAll();
  return NextResponse.json({ contas: results.length, falhas: results.filter((r) => !r.ok).length, results });
}
