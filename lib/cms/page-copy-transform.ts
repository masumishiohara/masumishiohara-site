/**
 * Apply approved page text to the original React tree on the server.
 * Only leaf text fields the visual editor can select are eligible. Unknown,
 * ambiguous, stale or duplicated source text fails the whole page closed.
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
  const values=Object.values(edits||{}).filter(e=>e.from!==e.to);
  if(!values.length)return tree;
  if(values.length>250)throw Error("編集された文章が多すぎます。");
  const lookup=new Map<string,string>();
  for(const {from,to} of values){
    if(typeof from!=="string"||typeof to!=="string"||
      !from.trim()||from.length>20000||to.length>20000||
      lookup.has(from))throw Error("承認済みページ文章が不正または重複しています。");
    lookup.set(from,to);
  }
  const seen=new Map<string,number>();
  function walk(node:ReactNode,change:boolean):ReactNode{
    if(Array.isArray(node))return Children.map(node,n=>walk(n,change));
    if(!isValidElement(node))return node;
    const props=node.props as {children?:ReactNode};
    const tag=typeof node.type==="string"?node.type:"";
    const original=props.children;
    const value=leaf(original);
    if(EDITABLE.has(tag)&&value!==null && lookup.has(value)){
      if(!change){seen.set(value,(seen.get(value)||0)+1);return node;}
      return cloneElement(node as ReactElement<{children?:ReactNode}>,{},
        lookup.get(value));
    }
    if(original===undefined)return node;
    const children=walk(original,change);
    if(children===original)return node;
    return cloneElement(node as ReactElement<{children?:ReactNode}>,{},children);
  }
  walk(tree,false);
  for(const from of lookup.keys()){
    if(seen.get(from)!==1)throw Error("文章の参照箇所が変更または重複しました。");
  }
  return walk(tree,true);
}
