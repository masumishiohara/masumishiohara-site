import { requireEditor } from "../../../../../lib/require-editor";
import { uploadStagingImage } from "../../../../../lib/cms/sanity-stage-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
// Vercel Functions accept 4.5MB by default; 4 MiB is a safe per-file limit.
// Larger originals require a separately approved direct-upload architecture.
const MAX_PAYLOAD = 4 * 1024 * 1024;

export async function POST(req: Request) {
  await requireEditor();
  try {
    const origin = req.headers.get("origin");
    const expectedHost = req.headers.get("host");
    if (!origin || !expectedHost || new URL(origin).host !== expectedHost ||
      new URL(origin).protocol !== new URL(req.url).protocol ||
      req.headers.get("x-cms-action") !== "1") {
      return Response.json({ error: "管理画面から操作してください。" }, { status: 403, headers });
    }
    const length = Number(req.headers.get("content-length") || 0);
    if (length > MAX_PAYLOAD) {
      return Response.json({
        error: "この安全なテスト用アップロード経路では4MB以内に制限しています。",
        maxBytes: MAX_PAYLOAD,
      }, { status: 413, headers });
    }
    const data = await req.formData();
    const file = data.get("file");
    if (!(file instanceof File) || file.size > MAX_PAYLOAD) {
      return Response.json({ error: "4MB以内の画像を指定してください。" }, { status: 413, headers });
    }
    const result = await uploadStagingImage(file);
    return Response.json(result, { headers });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error &&
      typeof error.status === "number" ? error.status : 500;
    const message = error instanceof Error ? error.message.slice(0, 400) : "アップロードに失敗しました。";
    return Response.json({ error: message }, { status, headers });
  }
}
