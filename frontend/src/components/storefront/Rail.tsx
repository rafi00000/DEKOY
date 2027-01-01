"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { SectionHeading } from "@/components/ui/SectionHeading";

export const RAIL_ITEM_CLASS =
  "w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[calc((100%-3*1.25rem)/4)]";

export const CATEGORY_RAIL_ITEM_CLASS =
  "w-[44%] shrink-0 snap-start sm:w-[31%] lg:w-[calc((100%-2*1.25rem)/3)]";

const arrowBtn =
  "flex size-11 items-center justify-center rounded-full border border-line bg-surface text-charcoal transition-colors hover:border-bottle hover:bg-sage/40 disabled:pointer-events-none disabled:opacity-35";

export function Rail({
  id,
  eyebrow,
  title,
  subtitle,
  href,
  linkLabel = "View all",
  itemCount,
  layout = "carousel",
  children,
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
  itemCount: number;
  /** Adaptive layout: compact grid avoids dead scroll tracks & whitespace when <= 4 items */
  layout?: "carousel" | "grid" | "category-grid";
  children: ReactNode;
}) {
  const track = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true, canScroll: false });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const canScroll = el.scrollWidth > el.clientWidth + 4;
    const pos = Math.abs(el.scrollLeft);
    const start = pos < 4;
    const end = pos + el.clientWidth >= el.scrollWidth - 4;
    setEdges((prev) =>
      prev.start === start && prev.end === end && prev.canScroll === canScroll
        ? prev
        : { start, end, canScroll }
    );
  }, []);

  useEffect(() => {
    if (layout !== "carousel") return;
    measure();
    const el = track.current;
    if (!el) return;
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [measure, itemCount, layout]);

  const page = (dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    el.scrollBy({ left: el.clientWidth * 0.85 * dir, behavior: "smooth" });
  };

  const gridClass =
    layout === "category-grid"
      ? itemCount === 1
        ? "grid grid-cols-1 max-w-sm gap-4"
        : itemCount === 2
          ? "grid grid-cols-2 max-w-3xl gap-3.5 sm:gap-5"
          : "grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-5"
      : itemCount === 1
        ? "grid grid-cols-1 max-w-[300px] gap-4"
        : itemCount === 2
          ? "grid grid-cols-2 max-w-2xl gap-3.5 sm:gap-5"
          : itemCount === 3
            ? "grid grid-cols-2 sm:grid-cols-3 max-w-5xl gap-3.5 sm:gap-5"
            : "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5";

  return (
    <section id={id} className="section-y scroll-mt-20">
      <div className="page-container">
        <SectionHeading
          eyebrow={eyebrow}
          title={title}
          subtitle={subtitle}
          action={
            <div className="flex items-center gap-2">
              {href && (
                <Link
                  href={href}
                  className="group me-1 inline-flex h-11 items-center gap-1.5 rounded-full px-1 text-sm font-semibold text-bottle underline decoration-bottle/40 underline-offset-4 transition-colors hover:decoration-bottle sm:me-2"
                >
                  {linkLabel}
                  <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              )}
              {layout === "carousel" && edges.canScroll && (
                <div className="hidden items-center gap-2 md:flex">
                  <button
                    type="button"
                    aria-label="Scroll left"
                    onClick={() => page(-1)}
                    disabled={edges.start}
                    className={arrowBtn}
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll right"
                    onClick={() => page(1)}
                    disabled={edges.end}
                    className={arrowBtn}
                  >
                    <ChevronRight className="size-5" />
                  </button>
                </div>
              )}
            </div>
          }
        />
      </div>

      {layout === "carousel" ? (
        <div className="page-container !pe-0 sm:!pe-6 lg:!pe-10">
          <ul
            ref={track}
            className="rail-hidden flex snap-x snap-mandatory gap-3 overflow-x-auto pe-4 sm:gap-5 sm:pe-0"
          >
            {children}
          </ul>
        </div>
      ) : (
        <div className="page-container">
          <ul className={gridClass}>{children}</ul>
        </div>
      )}
    </section>
  );
}
