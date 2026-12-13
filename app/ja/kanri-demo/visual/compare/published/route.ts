import { createHash } from "node:crypto";
import { workSeries } from "../../../../../work-series-data";

// 公開済みの静的ページだけを取得する。利用者の Cookie や下書きは転送しない。
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const page = params.get("page");
  if (page !== "home" && page !== "works") return new Response(null, { status: 400 });
  // 元画像はサイトに登録済みのパスだけ。候補写真や確認票は受け取らない。
  const original = params.get("original");
  const origin = params.get("origin") ?? "https://www.masumishiohara.com";
  if (!["https://www.masumishiohara.com", "https://masumishiohara.com"].includes(origin) ||
      (original !== null && !workSeries.some(series => series.heroImage === original))) {
    return new Response(null, { status: 400 });
  }
  const path = original ?? (page === "home" ? "/" : "/projects/botanical-portraits");
  const signal = AbortSignal.timeout(8000);
  let url = new URL(path, origin);
  try {
    for (let i = 0; i < 3; i++) {
      const res = await fetch(url, {
        signal, redirect: "manual", cache: "no-store", credentials: "omit",
        headers: { Accept: "text/html" },
      });
      const redirect = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && redirect) {
        url = new URL(redirect, url);
        if (!["https://www.masumishiohara.com", "https://masumishiohara.com"].includes(url.origin)
            || url.username || url.password || url.search || (url.pathname !== path && url.pathname !== path + "/")) break;
        continue;
      }
      if (!res.ok) break;
      if (original) {
        if (!res.headers.get("content-type")?.startsWith("image/")) break;
        const sha256 = createHash("sha256").update(new Uint8Array(await res.arrayBuffer())).digest("hex");
        return Response.json({ sha256 }, { headers: { "Cache-Control": "private, no-store" } });
      }
      if (!res.headers.get("content-type")?.includes("text/html")) break;
      return Response.json({ origin: url.origin, html: await res.text() }, {
        headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
      });
    }
  } catch { /* 取得できない場合は画面で明示する */ }
  return new Response(null, { status: 502 });
}
