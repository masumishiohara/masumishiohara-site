// 公開済みの静的ページだけを取得する。利用者の Cookie や下書きは転送しない。
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const page = new URL(request.url).searchParams.get("page");
  if (page !== "home" && page !== "works") return new Response(null, { status: 400 });
  const path = page === "home" ? "/" : "/projects/botanical-portraits";
  const signal = AbortSignal.timeout(8000);
  let url = new URL(path, "https://www.masumishiohara.com");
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
      if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) break;
      return Response.json({ origin: url.origin, html: await res.text() }, {
        headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
      });
    }
  } catch { /* 取得できない場合は画面で明示する */ }
  return new Response(null, { status: 502 });
}
