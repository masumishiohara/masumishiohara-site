export function japanesePath(path: string) {
  if (path === "/") return "/ja";
  // Only local page links. Image URLs and direct downloads stay shared.
  if (!/^\/(?!\/|ja(?:\/|$)|api\/|studio(?:\/|$))/.test(path) ||
      /\.[a-z0-9]+$/i.test(path.split(/[?#]/)[0])) return path;
  return "/ja" + path;
}

export function counterpart(path: string) {
  if (path === "/ja/sanity-works" || path === "/ja/works") return "/projects/botanical-portraits";
  if (path.startsWith("/ja/kanri-demo")) return "/";
  if (path === "/ja") return "/";
  if (path.startsWith("/ja/")) return path.slice(3);
  if (path === "/sanity-test") return "/ja/sanity-works";
  return japanesePath(path);
}
