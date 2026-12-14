import { requireEditor } from "../../../../../lib/require-editor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// No private or unapproved photograph is ever uploaded from the Free editor.
export async function POST() {
  await requireEditor();
  return Response.json({
    error: "未承認画像のSanityアップロードは禁止です。画像は端末内の暗号化バックアップに保持してください。",
    productionWritesEnabled: false,
  }, { status: 403, headers: { "Cache-Control": "no-store" } });
}
