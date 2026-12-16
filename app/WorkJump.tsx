"use client";
import { useEffect, useState, useRef } from "react";
type Option = { id: string; label: string };
export default function WorkJump({
  items,
  labels,
}: {
  items: Option[];
  labels: string[];
}) {
  const browsing = useRef(false);
  const [value, set] = useState(items[0].id);
  useEffect(() => {
    const update = () => {
      const id = location.hash.slice(1);
      if (items.some((x) => x.id === id)) set(id);
    };
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, [items]);
  function go(id: string) {
    const node = document.getElementById(id);
    if (!node) return;
    set(id);
    if (location.hash !== "#" + id) history.pushState(null, "", "#" + id);
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "start", behavior: "instant" });
  }
  return (
    <div className="workJump">
      <label>
        {labels[0]}
        <select
          value={value}
          onPointerDown={() => {
            browsing.current = false;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              go(value);
              return;
            }
            browsing.current =
              !e.altKey &&
              (e.key.startsWith("Arrow") ||
                ["Home", "End", "PageUp", "PageDown"].includes(e.key) ||
                e.key.length === 1);
          }}
          onChange={(e) =>
            browsing.current ? set(e.target.value) : go(e.target.value)
          }
        >
          {items.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={() => go(value)}>
        {labels[1]}
      </button>
    </div>
  );
}
