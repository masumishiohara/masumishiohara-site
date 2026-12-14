import "server-only";
import { type ReactNode } from "react";
import { applyPageCopyTree } from "./page-copy-transform";
import { getApprovedPublicCatalog } from "./public-release-reader";

/**
 * Always serves the original component tree unless the owner separately
 * switches CMS_SITE_RELEASE_SOURCE. No client hydration patch / SEO flash.
 */
export async function applyApprovedPageCopy(path:string,tree:ReactNode):Promise<ReactNode>{
  if(process.env.CMS_SITE_RELEASE_SOURCE!=="sanity-release-pointer")
    return tree;
  try{
    const catalog=await getApprovedPublicCatalog();
    if(catalog.source!=="sanity")return tree;
    const edits=catalog.text[path];
    if(!edits||!Object.keys(edits).length)return tree;
    return applyPageCopyTree(tree,edits);
  }catch{
    // A stale/mismatched edit MUST NOT render a partial page.
    console.error("[cms-release] approved page text mismatch; serving original page");
    return tree;
  }
}
