"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";

const DISMISS_KEY = "dekoy:announcement-dismissed";
const noopSubscribe = () => () => {};

function readDismissed(): string | null {
  try {
    return localStorage.getItem(DISMISS_KEY);
  } catch {
    return null;
  }
}

export function AnnouncementBar({
  enabled,
  text,
  href,
}: {
  enabled: boolean;
  text: string;
  href?: string;
}) {
  const stored = useSyncExternalStore(noopSubscribe, readDismissed, () => null);
  const [dismissedNow, setDismissedNow] = useState(false);

  if (!enabled || !text.trim()) return null;
  if (dismissedNow || stored === text) return null;

  const handleDismiss = () => {
    setDismissedNow(true);
    try {
      localStorage.setItem(DISMISS_KEY, text);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="on-forest relative px-11 py-2.5 text-center">
      <p className="text-xs font-medium tracking-wide text-ivory md:text-[0.8125rem]">
        {href ? (
          <Link href={href} className="underline-offset-4 hover:underline">
            {text}
          </Link>
        ) : (
          text
        )}
      </p>
      <button
        type="button"
        aria-label="Dismiss announcement"
        onClick={handleDismiss}
        className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ivory/75 transition-colors hover:bg-white/10 hover:text-ivory"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}
