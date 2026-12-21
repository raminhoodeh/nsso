"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

import VantaBackground from "@/components/VantaBackground";
import { TahoeGlassProvider } from "@/components/providers/TahoeGlassProvider";
import DimmingOverlay from "@/components/ui/DimmingOverlay";
import type { TahoeGlassWebGLSource } from "@/lib/tahoe-glass/types";
import { useDesktopChromeGlassPolicy } from "@/lib/tahoe-glass/chrome-policy";
import { resolveTahoeNavPlatformRoute } from "@/lib/tahoe-glass/nav-platform";
import {
  routeOwnsTahoeScene,
  routeUsesDeckBackground,
  routeSuppressesGlobalTahoeSurfaces,
} from "@/lib/tahoe-glass/route-boundaries";
import {
  DECK_BACKGROUND_ASSET,
  DECK_BACKGROUND_COLOR,
  DECK_BACKGROUND_IMAGE_SOURCE,
  DECK_BACKGROUND_LABEL,
} from "@/lib/deck-background";
import {
  GOLD_BACKGROUND_ASSET,
  GOLD_BACKGROUND_COLOR,
  GOLD_BACKGROUND_IMAGE_SOURCE,
  GOLD_BACKGROUND_LABEL,
  LIGHT_SKY_BACKGROUND_ASSET,
  LIGHT_SKY_BACKGROUND_COLOR,
  LIGHT_SKY_BACKGROUND_IMAGE_SOURCE,
  LIGHT_SKY_BACKGROUND_LABEL,
  NSSO_SITE_THEME,
  NSSO_SKY_SCENE,
} from "@/lib/site-theme";

const GOLD_SCENE = (
  <div
    data-nsso-gold-background="true"
    className="h-full w-full bg-cover bg-center bg-no-repeat"
    style={{
      backgroundColor: GOLD_BACKGROUND_COLOR,
      backgroundImage: `url('${GOLD_BACKGROUND_ASSET}')`,
    }}
  />
);

// The bright trailer sky, anchored to its clouds along the bottom edge.
const LIGHT_SKY_SCENE = (
  <div
    data-nsso-light-sky-background="true"
    className="h-full w-full bg-cover bg-bottom bg-no-repeat"
    style={{
      backgroundColor: LIGHT_SKY_BACKGROUND_COLOR,
      backgroundImage: `url('${LIGHT_SKY_BACKGROUND_ASSET}')`,
    }}
  />
);

const DECK_SCENE = (
  <div
    data-nsso-deck-background="true"
    className="h-full w-full bg-cover bg-center bg-no-repeat"
    style={{
      backgroundColor: DECK_BACKGROUND_COLOR,
      backgroundImage: `url('${DECK_BACKGROUND_ASSET}')`,
    }}
  />
);

export default function NSSOTahoeGlassEnvironment({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const vantaCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const usesDeckBackground = routeUsesDeckBackground(pathname);
  const editorRoute = pathname.replace(/\/+$/, "") === "/dashboard" ||
    /^\/dashboard\/products\/[^/]+\/creator\/?$/.test(pathname);
  // Static deck pixels can be sampled directly. On desktop Chrome this avoids
  // serializing and repainting a full SVG displacement image on every scroll.
  // The existing mobile/Safari and non-editor backend policies stay intact.
  const preferEditorWebGL = useDesktopChromeGlassPolicy(resolveTahoeNavPlatformRoute, editorRoute);
  // Personal apps retain their own material policy. Core nsso surfaces share
  // the supplied convex engine without restarting or duplicating the scene.
  const materialFamily = routeSuppressesGlobalTahoeSurfaces(pathname) ||
    /^\/(?:film|places|dreamsea)(?:\/|$)/.test(pathname)
      ? "candidate"
      : "supplied";

  const exposeVantaCanvas = React.useCallback(
    (canvas: HTMLCanvasElement | null) => {
      vantaCanvasRef.current = canvas;
    },
    [],
  );

  const vantaWebglSource = React.useMemo<TahoeGlassWebGLSource>(
    () => ({
      kind: "canvas",
      getElement: () => vantaCanvasRef.current,
      dynamic: false,
      fit: "stretch",
      label: "vanta-clouds-canvas",
    }),
    [],
  );

  if (routeOwnsTahoeScene(pathname)) {
    return <>{children}</>;
  }

  const gold = NSSO_SITE_THEME === "gold";
  const lightSky = !gold && NSSO_SKY_SCENE === "light";
  const scene = gold
    ? GOLD_SCENE
    : lightSky
    ? LIGHT_SKY_SCENE
    : usesDeckBackground
    ? DECK_SCENE
    : <VantaBackground onCanvasChange={exposeVantaCanvas} />;
  const webglSource = gold
    ? GOLD_BACKGROUND_IMAGE_SOURCE
    : lightSky
    ? LIGHT_SKY_BACKGROUND_IMAGE_SOURCE
    : usesDeckBackground
    ? DECK_BACKGROUND_IMAGE_SOURCE
    : vantaWebglSource;
  const sourceLabel = gold
    ? GOLD_BACKGROUND_LABEL
    : lightSky
    ? LIGHT_SKY_BACKGROUND_LABEL
    : usesDeckBackground
    ? DECK_BACKGROUND_LABEL
    : "vanta-clouds";

  return (
    <TahoeGlassProvider
      materialFamily={materialFamily}
      className="min-h-screen"
      contentClassName="min-h-screen"
      scene={scene}
      // Keep the same blue base during source startup, WebGL recovery and
      // profile-to-product navigation; transparent frames must not reveal black.
      sceneStyle={{
        backgroundColor: gold ? GOLD_BACKGROUND_COLOR : lightSky ? LIGHT_SKY_BACKGROUND_COLOR : usesDeckBackground ? DECK_BACKGROUND_COLOR : "#586E91",
      }}
      sourceLabel={sourceLabel}
      preferredBackend="auto"
      preferWebGLWhenAvailable={preferEditorWebGL}
      fallback="webgl"
      webglSource={webglSource}
    >
      <DimmingOverlay />
      <div className="relative z-[1] min-h-screen">{children}</div>
    </TahoeGlassProvider>
  );
}
