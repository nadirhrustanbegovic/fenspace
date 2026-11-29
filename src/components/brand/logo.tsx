import Image from "next/image";
import fenspaceLogo from "@/assets/brand/fenspace-logo.png";
import fenspaceMark from "@/assets/brand/fenspace-mark.png";
import { cn } from "@/lib/utils";

/** The hexagon mark on its own, for tight spaces. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <Image
      src={fenspaceMark}
      alt="FENSpace"
      className={cn("h-8 w-auto", className)}
      sizes="32px"
      loading="eager"
    />
  );
}

/**
 * Full FENSpace logo (mark + wordmark). When it sits inside a link, give the link an
 * aria-label describing the destination; that label is what screen readers announce.
 */
export function Logo({
  className,
  showWordmark = true,
}: {
  className?: string;
  showWordmark?: boolean;
}) {
  if (!showWordmark) return <LogoMark className={className} />;
  return (
    <Image
      src={fenspaceLogo}
      alt="FENSpace"
      className={cn("h-10 w-auto", className)}
      sizes="140px"
      loading="eager"
    />
  );
}
