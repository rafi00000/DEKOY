import { cn } from "@/lib/utils";

export function Logo({
  tone = "dark",
  variant = "wordmark",
  className,
}: {
  tone?: "dark" | "light";
  variant?: "wordmark" | "lockup" | "mark";
  className?: string;
}) {
  if (variant === "mark") {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src="/brand/dekoy-mark.png"
        alt="DEKOY"
        width={32}
        height={32}
        decoding="async"
        className={cn("h-8 w-8 rounded-lg object-contain", className)}
      />
    );
  }

  if (variant === "lockup" || tone === "light") {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src="/brand/dekoy-lockup-light.webp"
        alt="DEKOY"
        width={160}
        height={95}
        decoding="async"
        className={cn("h-8 w-auto object-contain", className)}
      />
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/brand/dekoy-wordmark-dark.webp"
      alt="DEKOY"
      width={160}
      height={18}
      decoding="async"
      className={cn("h-5 w-auto object-contain", className)}
    />
  );
}
