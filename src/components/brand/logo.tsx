import Image, { type StaticImageData } from "next/image";
import fenspaceLogoDark from "@/assets/brand/fenspace-logo-dark.png";
import fenspaceLogo from "@/assets/brand/fenspace-logo.png";
import fenspaceMarkDark from "@/assets/brand/fenspace-mark-dark.png";
import fenspaceMark from "@/assets/brand/fenspace-mark.png";
import { cn } from "@/lib/utils";

/**
 * Renders the light-theme artwork (charcoal ink) and the dark-theme artwork (light ink)
 * and lets CSS show the one that matches the theme, so the logo is right before hydration.
 */
function ThemedImage({
  light,
  dark,
  className,
  sizes,
}: {
  light: StaticImageData;
  dark: StaticImageData;
  className: string;
  sizes: string;
}) {
  return (
    <>
      <Image
        src={light}
        alt="FENSpace"
        className={cn(className, "dark:hidden")}
        sizes={sizes}
        loading="eager"
      />
      <Image
        src={dark}
        alt="FENSpace"
        className={cn(className, "hidden dark:block")}
        sizes={sizes}
        loading="eager"
      />
    </>
  );
}

/** The hexagon mark on its own, for tight spaces. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <ThemedImage
      light={fenspaceMark}
      dark={fenspaceMarkDark}
      className={cn("h-8 w-auto", className)}
      sizes="32px"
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
    <ThemedImage
      light={fenspaceLogo}
      dark={fenspaceLogoDark}
      className={cn("h-10 w-auto", className)}
      sizes="140px"
    />
  );
}
