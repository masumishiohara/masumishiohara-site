"use client";
import { usePathname } from "next/navigation";
import Room from "./Room";
import Multilingual from "./multi/Multilingual";

export default function Workspace(props: { commit: string }) {
  return usePathname() === "/ja/kanri-demo/visual/multi" ? (
    <Multilingual />
  ) : (
    <Room {...props} />
  );
}
