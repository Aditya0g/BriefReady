"use client";

import { useEffect, useRef } from "react";

/**
 * Fixed WebGL planet backdrop (Ascend UI template).
 * Loads the scene lazily; skipped entirely when the user prefers reduced motion
 * or when WebGL is not available, leaving the CSS starfield in place.
 */
export function PlanetBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cleanup: (() => void) | null = null;
    let cancelled = false;

    import("@/lib/planetScene")
      .then(({ mountPlanetScene }) => {
        // Never start a scene after this effect was cleaned up (React dev
        // StrictMode mounts, unmounts, and mounts again on the same canvas).
        if (cancelled) return null;
        return mountPlanetScene(canvas, () => cancelled).then((dispose) => {
          if (cancelled || !canvas.isConnected) {
            dispose();
            return;
          }
          cleanup = dispose;
        });
      })
      .catch((err) => {
        console.error("[BriefReady] Planet scene could not start", err);
      });

    return () => {
      cancelled = true;
      cleanup?.();
      cleanup = null;
    };
  }, []);

  return <canvas ref={canvasRef} className="planet-canvas" aria-hidden="true" />;
}
