/**
 * Server-render approved page text by the SAME DOM element order as the
 * visual manager (main.querySelectorAll("h1,h2,h3,p,span,strong,a,li")).
 * Only leaf text is replaceable; exact old text MUST match. Any stale,
 * ambiguous, unexpected or missing edit aborts the ENTIRE transformation.
 *
 * Unchanged trees are returned as-is: production remains the design baseline.
 */
import {
  Children, cloneElement, isValidElement,
  type ReactElement, type ReactNode,
} from "react";
type CopyPair={from:string;to:string};
export type PageCopyEdits=Record<string,CopyPair>;
const EDITABLE=new Set(["h1","h2","h3","p","span","strong","a","li"]);
function leaf(node:ReactNode) {
  if(typeof node==="string"||typeof node==="number") return String(node);
  if(Array.isArray(node) && node.every((n)=>
      typeof n==="string"||typeof n==="number"))
    return node.join("");
  return null;
}
export function applyPageCopyTree(tree:ReactNode,edits:PageCopyEdits):ReactNode{
  const rows=Object.entries(edits||{})
    .filter(([,pair])=>pair?.from!==pair?.to);
  if(!rows.length)return tree;
  if(rows.length>250)throw Error("編集された文章が多すぎます。");
  const lookup=new Map<number,CopyPair>();
  for(const [raw,pair] of rows){
    if(!/^(0|[1-9][0-9]{0,5})$/.test(raw)||
      !pair||typeof pair.from!=="string"||
      typeof pair.to!=="string"||!pair.from.trim()||
      pair.from.length>20000||pair.to.length>20000)
      throw Error("公開版の文章識別子・内容が不正です。");
    lookup.set(Number(raw),pair);
  }
  function traverse(change:boolean):ReactNode{
    let position=0;
    const found=new Set<number>();
    function walk(node:ReactNode):ReactNode{
      if(Array.isArray(node))
        return Children.map(node,(child)=>walk(child));
      if(!isValidElement(node))return node;
      const props=node.props as {children?:ReactNode};
      const tag=typeof node.type==="string"?node.type:"";
      const original=props.children;
      if(EDITABLE.has(tag)){
        // The visual manager's DOM index includes non-leaf elements.
        const index=position++;
        const edit=lookup.get(index);
        if(edit){
          const value=leaf(original);
          if(value!==edit.from)
            throw Error("ページ文章が元の公開内容と一致しません: "+index);
          found.add(index);
          if(change)
            return cloneElement(node as ReactElement<{children?:ReactNode}>,
              {},edit.to);
        }
      }
      if(original===undefined)return node;
      const children=walk(original);
      if(children===original)return node;
      return cloneElement(node as ReactElement<{children?:ReactNode}>,
        {},children);
    }
    const result=walk(tree);
    if(found.size!==lookup.size)
      throw Error("公開版の文章IDが現在のページにありません。");
    return result;
  }
  traverse(false);
  return traverse(true);
}
