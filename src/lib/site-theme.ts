import type { TahoeGlassWebGLSource } from "@/lib/tahoe-glass/types";

/**
 * nsso's site-wide look. "gold" = black and gold for everyone (Troy, Dec 2026).
 * Set to "sky" to bring back the original blue sky and clouds.
 */
export const NSSO_SITE_THEME: "gold" | "sky" = "sky";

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

/**
 * Which sky the "sky" theme paints behind every page.
 * "light" = the bright sky and clouds from the nsso trailer (Troy, Dec 21 2026).
 * "classic" = the original Vanta clouds on profiles and the deck blue elsewhere.
 */
export const NSSO_SKY_SCENE: "light" | "classic" = "light";

/** A still of the trailer's sky (text painted out), shown on every page. */
export const LIGHT_SKY_BACKGROUND_ASSET = "/assets/backgrounds/nsso-light-sky.webp";
export const LIGHT_SKY_BACKGROUND_COLOR = "#cddff5";
export const LIGHT_SKY_BACKGROUND_LABEL = "nsso-light-sky";

export const LIGHT_SKY_BACKGROUND_IMAGE_SOURCE = {
  kind: "image",
  src: LIGHT_SKY_BACKGROUND_ASSET,
  fit: "cover",
  label: LIGHT_SKY_BACKGROUND_LABEL,
} as const satisfies TahoeGlassWebGLSource;
