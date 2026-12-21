import type { TahoeGlassWebGLSource } from "@/lib/tahoe-glass/types";

/**
 * nsso's site-wide look. "gold" = black and gold for everyone (Troy, Dec 2026).
 * Set to "sky" to bring back the original blue sky and clouds.
 */
export const NSSO_SITE_THEME: "gold" | "sky" = "gold";

export const GOLD_BACKGROUND_ASSET = "/assets/backgrounds/nsso-gold-night.webp";
export const GOLD_BACKGROUND_COLOR = "#070708";
export const GOLD_BACKGROUND_LABEL = "nsso-gold-night";

/** The glass renderer samples the same dark pixels people see. */
export const GOLD_BACKGROUND_IMAGE_SOURCE = {
  kind: "image",
  src: GOLD_BACKGROUND_ASSET,
  fit: "cover",
  label: GOLD_BACKGROUND_LABEL,
} as const satisfies TahoeGlassWebGLSource;
