"use client";

import { useEffect, useRef, useState } from "react";

const MIN_SCALE = 1;
const MAX_SCALE = 5;

function touchDistance(touches: TouchList): number {
  if (touches.length < 2) return 0;
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

type PinchZoomImageProps = {
  src: string;
  alt: string;
  className?: string;
};

/** Zoom con pinch + pan quando ingrandito (WKWebView ha maximumZoomScale = 1). */
export function PinchZoomImage({ src, alt, className }: PinchZoomImageProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef({ scale: 1, x: 0, y: 0 });
  const gestureRef = useRef<{
    mode: "pinch" | "pan";
    startDist: number;
    startScale: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  viewRef.current = view;

  useEffect(() => {
    setView({ scale: 1, x: 0, y: 0 });
  }, [src]);

  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;

    function applyView(next: typeof viewRef.current) {
      viewRef.current = next;
      setView(next);
    }

    function onTouchStart(event: TouchEvent) {
      const v = viewRef.current;
      if (event.touches.length === 2) {
        gestureRef.current = {
          mode: "pinch",
          startDist: touchDistance(event.touches),
          startScale: v.scale,
          startX: v.x,
          startY: v.y,
          originX: 0,
          originY: 0,
        };
      } else if (event.touches.length === 1 && v.scale > MIN_SCALE + 0.02) {
        const touch = event.touches[0];
        gestureRef.current = {
          mode: "pan",
          startDist: 0,
          startScale: v.scale,
          startX: v.x,
          startY: v.y,
          originX: touch.clientX,
          originY: touch.clientY,
        };
      }
    }

    function onTouchMove(event: TouchEvent) {
      const g = gestureRef.current;
      if (!g) return;

      if (g.mode === "pinch" && event.touches.length >= 2) {
        event.preventDefault();
        const dist = touchDistance(event.touches);
        if (g.startDist <= 0) return;
        const nextScale = clamp(
          g.startScale * (dist / g.startDist),
          MIN_SCALE,
          MAX_SCALE,
        );
        const v = viewRef.current;
        applyView({
          scale: nextScale,
          x: nextScale <= MIN_SCALE ? 0 : v.x,
          y: nextScale <= MIN_SCALE ? 0 : v.y,
        });
      } else if (g.mode === "pan" && event.touches.length === 1) {
        event.preventDefault();
        const touch = event.touches[0];
        applyView({
          scale: g.startScale,
          x: g.startX + (touch.clientX - g.originX),
          y: g.startY + (touch.clientY - g.originY),
        });
      }
    }

    function onTouchEnd() {
      gestureRef.current = null;
      const v = viewRef.current;
      if (v.scale <= MIN_SCALE) {
        applyView({ scale: 1, x: 0, y: 0 });
      }
    }

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);

    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [src]);

  return (
    <div
      ref={shellRef}
      className={`flex max-h-full min-h-0 w-full min-w-0 flex-1 items-center justify-center touch-none ${className ?? ""}`}
      onClick={(event) => event.stopPropagation()}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="max-h-[min(100dvh-5rem,100%)] max-w-full select-none object-contain"
        style={{
          transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
          transformOrigin: "center center",
          willChange: view.scale > 1 ? "transform" : undefined,
        }}
      />
    </div>
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}