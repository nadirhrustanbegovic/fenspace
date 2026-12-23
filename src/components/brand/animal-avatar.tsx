import type * as React from "react";
import type { AvatarAnimal } from "@/domain/avatars";
import { cn } from "@/lib/utils";

/*
 * Animal avatars (D-39): flat, single-color glyphs on a soft green circle, drawn for FENSpace.
 * Shapes use the avatar green (currentColor); details are cut out in the circle color
 * (`fill-avatar` / `stroke-avatar`), so each glyph stays two-tone in both themes.
 * Coordinates are on a 48×48 grid whose circle is centred at (24, 24).
 */
const CUT = "fill-avatar";
const LINE = "fill-none stroke-avatar";

const GLYPHS: Record<AvatarAnimal, React.ReactNode> = {
  fox: (
    <>
      <path d="M10 11 L19 18 H29 L38 11 L37 26 L24 39 L11 26 Z" />
      <path
        className={CUT}
        d="M13.5 15.5 L17.5 18.8 L14.2 21.5 Z M34.5 15.5 L30.5 18.8 L33.8 21.5 Z"
      />
      <path className={CUT} d="M15.5 28 L24 31.5 L32.5 28 L24 38 Z" />
      <circle cx="24" cy="35" r="1.8" />
      <circle className={CUT} cx="19" cy="24.5" r="1.8" />
      <circle className={CUT} cx="29" cy="24.5" r="1.8" />
    </>
  ),
  owl: (
    <>
      <path d="M13 12 L19 17.5 H29 L35 12 V31 Q35 40 24 40 Q13 40 13 31 Z" />
      <circle className={CUT} cx="19.5" cy="25" r="4.6" />
      <circle className={CUT} cx="28.5" cy="25" r="4.6" />
      <circle cx="19.5" cy="25" r="2" />
      <circle cx="28.5" cy="25" r="2" />
      <path className={CUT} d="M22.3 30 H25.7 L24 33.5 Z" />
      <path
        className={LINE}
        strokeWidth="1.6"
        strokeLinecap="round"
        d="M19 36 L21 37.5 L24 36 L27 37.5 L29 36"
      />
    </>
  ),
  turtle: (
    <>
      <path d="M9 30 Q9 15 24 15 Q39 15 39 30 Z" />
      <circle cx="40.5" cy="27" r="3.6" />
      <rect x="12" y="29" width="5.5" height="6" rx="2.4" />
      <rect x="30.5" y="29" width="5.5" height="6" rx="2.4" />
      <path d="M9.5 28.5 L5 31 L10 31.5 Z" />
      <path
        className={LINE}
        strokeWidth="1.6"
        strokeLinejoin="round"
        d="M24 18.5 L29.5 22 V27 H18.5 V22 Z M24 18.5 V15 M29.5 22 L35 19.5 M18.5 22 L13 19.5"
      />
      <circle className={CUT} cx="41.5" cy="26" r="1" />
    </>
  ),
  rabbit: (
    <>
      <ellipse cx="18.5" cy="14" rx="3.8" ry="9.5" />
      <ellipse cx="29.5" cy="14" rx="3.8" ry="9.5" />
      <ellipse className={CUT} cx="18.5" cy="14.5" rx="1.5" ry="6.5" />
      <ellipse className={CUT} cx="29.5" cy="14.5" rx="1.5" ry="6.5" />
      <circle cx="24" cy="30" r="10.5" />
      <circle className={CUT} cx="20" cy="28.5" r="1.7" />
      <circle className={CUT} cx="28" cy="28.5" r="1.7" />
      <path className={CUT} d="M22.2 32.2 H25.8 L24 34.4 Z" />
    </>
  ),
  fish: (
    <>
      <path d="M7 24 Q16 12 30 22 L41 14 L38.5 24 L41 34 L30 26 Q16 36 7 24 Z" />
      <circle className={CUT} cx="14.5" cy="22.5" r="2" />
      <path
        className={LINE}
        strokeWidth="1.8"
        strokeLinecap="round"
        d="M20 18.5 Q23.5 24 20 29.5"
      />
      <path className={LINE} strokeWidth="1.4" strokeLinecap="round" d="M25 21 Q26.5 24 25 27" />
    </>
  ),
  cat: (
    <>
      <path d="M12 12 L19.5 19 H28.5 L36 12 V30 Q36 39 24 39 Q12 39 12 30 Z" />
      <path className={CUT} d="M15 16.8 L17.6 19.6 L15 21.5 Z M33 16.8 L30.4 19.6 L33 21.5 Z" />
      <ellipse className={CUT} cx="19" cy="27" rx="2" ry="2.7" />
      <ellipse className={CUT} cx="29" cy="27" rx="2" ry="2.7" />
      <path className={CUT} d="M22.4 31 H25.6 L24 33 Z" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        d="M11 30.5 L5.5 29.5 M11 33.5 L6 34.5 M37 30.5 L42.5 29.5 M37 33.5 L42 34.5"
      />
    </>
  ),
  bear: (
    <>
      <circle cx="14.5" cy="15" r="5.5" />
      <circle cx="33.5" cy="15" r="5.5" />
      <circle className={CUT} cx="14.5" cy="15" r="2.4" />
      <circle className={CUT} cx="33.5" cy="15" r="2.4" />
      <circle cx="24" cy="27" r="12.5" />
      <ellipse className={CUT} cx="24" cy="31.5" rx="5.5" ry="4.3" />
      <ellipse cx="24" cy="29.6" rx="2.2" ry="1.5" />
      <circle className={CUT} cx="19" cy="24" r="1.8" />
      <circle className={CUT} cx="29" cy="24" r="1.8" />
    </>
  ),
  penguin: (
    <>
      <path d="M15 24 Q9 31 12.5 36 L15.5 33 Z M33 24 Q39 31 35.5 36 L32.5 33 Z" />
      <ellipse cx="24" cy="26.5" rx="10" ry="13.5" />
      <path
        className={CUT}
        d="M24 21.5 C30 21.5 31 27 31 31 C31 36 28 38.5 24 38.5 C20 38.5 17 36 17 31 C17 27 18 21.5 24 21.5 Z"
      />
      <circle className={CUT} cx="20.8" cy="18.5" r="1.6" />
      <circle className={CUT} cx="27.2" cy="18.5" r="1.6" />
      <path d="M22 21.5 H26 L24 24.5 Z" />
      <ellipse cx="20" cy="40.5" rx="3.2" ry="1.5" />
      <ellipse cx="28" cy="40.5" rx="3.2" ry="1.5" />
    </>
  ),
  whale: (
    <>
      <path d="M6 27 Q6 18 19 18 Q31 18 34.5 26 Q37.5 22 39.5 17 Q43.5 21 41 26 Q43.5 29 41.5 32 Q38 30 35.5 29 Q33 35 22 35 H14 Q6 35 6 27 Z" />
      <path className={LINE} strokeWidth="1.6" strokeLinecap="round" d="M9 30 Q19 33.5 30 30" />
      <circle className={CUT} cx="13.5" cy="25" r="1.7" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        d="M19 15 V11 M19 11 Q16 9 14.5 10.5 M19 11 Q22 9 23.5 10.5"
      />
    </>
  ),
  deer: (
    <>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.5 17 L16.5 8 M17.7 11.5 L12.5 9.5 M28.5 17 L31.5 8 M30.3 11.5 L35.5 9.5"
      />
      <ellipse cx="13" cy="21" rx="5" ry="2.6" transform="rotate(20 13 21)" />
      <ellipse cx="35" cy="21" rx="5" ry="2.6" transform="rotate(-20 35 21)" />
      <path d="M16.5 20 Q24 15 31.5 20 L28.5 35 Q24 40.5 19.5 35 Z" />
      <circle className={CUT} cx="20.5" cy="24.5" r="1.6" />
      <circle className={CUT} cx="27.5" cy="24.5" r="1.6" />
      <ellipse className={CUT} cx="24" cy="35" rx="2.2" ry="1.6" />
    </>
  ),
  hedgehog: (
    <>
      <path d="M5.5 34 L10.5 32.3 L6.4 29.6 L11.3 29 L8.3 25.1 L13.1 26.1 L11.5 21.4 L15.8 23.9 L15.8 18.9 L19 22.7 L20.6 18 L22.5 22.6 L25.5 18.7 L25.8 23.6 L29.9 20.9 L28.5 25.7 L33.3 24.5 L30.5 28.5 Z" />
      <ellipse cx="21" cy="32" rx="13" ry="5.5" />
      <path d="M28 27 Q33 25.5 36.5 28.5 L42 31.5 Q38 35 33 35.5 Q28 35.5 28 31 Z" />
      <path className={LINE} strokeWidth="1.6" strokeLinecap="round" d="M30 26 Q27 30.5 30 35.5" />
      <circle className={CUT} cx="34.5" cy="29.5" r="1.4" />
      <circle cx="42" cy="31.6" r="1.7" />
      <rect x="15" y="36" width="3.4" height="4" rx="1.5" />
      <rect x="25" y="36" width="3.4" height="4" rx="1.5" />
    </>
  ),
  bee: (
    <>
      <ellipse cx="21" cy="18" rx="4.2" ry="6.5" transform="rotate(-25 21 18)" opacity="0.55" />
      <ellipse cx="28.5" cy="18" rx="4.2" ry="6.5" transform="rotate(25 28.5 18)" opacity="0.55" />
      <ellipse cx="25" cy="29" rx="10.5" ry="7.5" />
      <circle cx="13" cy="28.5" r="4.6" />
      <path d="M35 27.6 L40.5 29 L35 30.4 Z" />
      <path className={LINE} strokeWidth="2.4" d="M22 21 V37 M28 21.5 V36.5" />
      <circle className={CUT} cx="11.8" cy="27.5" r="1.3" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        d="M11.5 24.5 Q9.5 20.5 7.5 19.5 M14.5 24 Q15 20 17 18.5"
      />
    </>
  ),
  bird: (
    <>
      <path d="M12 27 L5.5 21 L6.5 31 Z" />
      <circle cx="22" cy="26.5" r="11" />
      <path d="M32 23.5 L38.5 25.8 L32 28 Z" />
      <path className={CUT} d="M15 28 Q22 37 29.5 28.5 Q22 31.5 15 28 Z" />
      <circle className={CUT} cx="26.5" cy="21.5" r="1.8" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        d="M20 37 V41 M24.5 37 V41"
      />
    </>
  ),
  snail: (
    <>
      <path d="M7 36 Q7 30.5 13 30.5 H38 Q42 30.5 42 36 Z" />
      <path d="M11 31 V21 Q11 17.5 14 17.5 Q17 17.5 17 21 V31 Z" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        d="M12.5 18 L10.5 11.5 M15.5 18 L17 11.5"
      />
      <circle cx="10.5" cy="11" r="1.8" />
      <circle cx="17" cy="11" r="1.8" />
      <circle cx="28.5" cy="21.5" r="10" />
      <path
        className={LINE}
        strokeWidth="1.8"
        strokeLinecap="round"
        d="M28.5 21.5 m0 -1.6 a1.6 1.6 0 1 1 -1.6 1.6 a3.6 3.6 0 1 1 3.6 3.6 a5.8 5.8 0 1 1 5.8 -5.8"
      />
      <circle className={CUT} cx="14" cy="24" r="1.2" />
    </>
  ),
  panda: (
    <>
      <circle cx="14.5" cy="15" r="5.5" />
      <circle cx="33.5" cy="15" r="5.5" />
      <circle cx="24" cy="27" r="12.5" />
      <ellipse className={CUT} cx="18.8" cy="25" rx="3.4" ry="4.4" transform="rotate(25 18.8 25)" />
      <ellipse
        className={CUT}
        cx="29.2"
        cy="25"
        rx="3.4"
        ry="4.4"
        transform="rotate(-25 29.2 25)"
      />
      <circle cx="19.2" cy="25" r="1.5" />
      <circle cx="28.8" cy="25" r="1.5" />
      <ellipse className={CUT} cx="24" cy="31.5" rx="2.4" ry="1.7" />
      <path
        className={LINE}
        strokeWidth="1.5"
        strokeLinecap="round"
        d="M21.5 34.5 Q24 36.5 26.5 34.5"
      />
    </>
  ),
  frog: (
    <>
      <circle cx="15" cy="18.5" r="5.8" />
      <circle cx="33" cy="18.5" r="5.8" />
      <path d="M7.5 30 Q7.5 20 24 20 Q40.5 20 40.5 30 Q40.5 38.5 24 38.5 Q7.5 38.5 7.5 30 Z" />
      <circle className={CUT} cx="15" cy="18.5" r="3.2" />
      <circle className={CUT} cx="33" cy="18.5" r="3.2" />
      <circle cx="15.5" cy="19" r="1.6" />
      <circle cx="33.5" cy="19" r="1.6" />
      <path className={LINE} strokeWidth="1.8" strokeLinecap="round" d="M15 30 Q24 35.5 33 30" />
      <circle className={CUT} cx="21.5" cy="25.5" r="0.9" />
      <circle className={CUT} cx="26.5" cy="25.5" r="0.9" />
    </>
  ),
};

const SIZES = {
  xs: "size-5",
  sm: "size-6",
  md: "size-8",
  lg: "size-10",
  xl: "size-16",
  "2xl": "size-20",
} as const;

/**
 * A student's animal avatar. Decorative by default, because the name is shown next to it;
 * pass `label` where it stands alone.
 */
export function AnimalAvatar({
  animal,
  size = "md",
  label,
  className,
}: {
  animal: AvatarAnimal;
  size?: keyof typeof SIZES;
  label?: string;
  className?: string;
}) {
  return (
    <span
      data-animal={animal}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      className={cn(
        "inline-flex shrink-0 overflow-hidden rounded-full bg-avatar text-avatar-foreground",
        SIZES[size],
        className,
      )}
    >
      <svg viewBox="0 0 48 48" fill="currentColor" className="size-full" focusable="false">
        {GLYPHS[animal]}
      </svg>
    </span>
  );
}
