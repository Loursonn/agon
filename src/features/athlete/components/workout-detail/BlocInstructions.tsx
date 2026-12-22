import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Consigne d'un bloc : retours à la ligne gardés, repliée à 3 lignes si elle est longue. */
export function BlocInstructions({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => setLong(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, open]);

  return (
    <div className="mb-2">
      <p ref={ref} className={cn("whitespace-pre-wrap break-words text-[12.5px] leading-[1.45] text-agon-tx2", !open && "line-clamp-3")}>
        {text}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="-my-1.5 flex min-h-11 cursor-pointer items-center border-none bg-transparent p-0 pr-4 font-[inherit] text-[12.5px] font-semibold text-agon-tx underline"
        >
          {open ? "Voir moins" : "Voir plus"}
        </button>
      )}
    </div>
  );
}
