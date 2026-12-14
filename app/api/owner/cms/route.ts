import { requireEditor } from "../../../../lib/require-editor";
import { productionAudit } from "../../../../lib/cms/sanity-stage-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const safeHeaders = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

// Public Sanity datasets cannot protect unpublished work. Never transmit
// private drafts or assets from a Free-plan owner editor to the server.
export async function GET(request: Request) {
  await requireEditor();
  const view = new URL(request.url).searchParams.get("view");
  if (view !== "audit") return Response.json({
    mode: "free-local-only",
    productionWritesEnabled: false,
    privateDraftsSentToServer: false,
    note: "下書きはブラウザ内と暗号化バックアップにのみ保存します。",
  }, { headers: safeHeaders });
  return Response.json(await productionAudit(), { headers: safeHeaders });
}
export async function POST() {
  await requireEditor();
  return Response.json({
    error: "Sanity Freeでは未公開下書きを外部へ送信できません。無料モードではすべてのCMS書き込みを禁止しています。",
    productionWritesEnabled: false,
  }, { status: 403, headers: safeHeaders });
}
