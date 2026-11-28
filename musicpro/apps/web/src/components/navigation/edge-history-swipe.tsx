"use client";

import { useEffect } from "react";

const EDGE_PX = 22;
const MIN_DX = 64;

/**
 * Lo swipe dal bordo di iOS non parte: html/body hanno overflow-x:clip.
 * Dal bordo sinistro si torna indietro, dal destro si va avanti.
 */
export function EdgeHistorySwipe() {
  useEffect(() => {
    let startX = 0;
    let startY = 0;
    let edge: "back" | "forward" | null = null;
    let claimed = false;

    function blockedTarget(target: EventTarget | null) {
      if (!(target instanceof Element)) return false;
      return Boolean(
        target.closest(
          'input, textarea, select, [role="dialog"], [data-edge-swipe-ignore]',
        ),
      );
    }

    function onStart(event: TouchEvent) {
      claimed = false;
      edge = null;
      if (event.touches.length !== 1) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (blockedTarget(event.target)) return;
      const touch = event.touches[0]!;
      const width = window.innerWidth;
      if (touch.clientX <= EDGE_PX) edge = "back";
      else if (touch.clientX >= width - EDGE_PX) edge = "forward";
      else return;
      startX = touch.clientX;
      startY = touch.clientY;
    }

    function onMove(event: TouchEvent) {
      if (!edge || event.touches.length !== 1) return;
      const touch = event.touches[0]!;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      const outward = edge === "back" ? dx > 12 : dx < -12;
      if (!outward || Math.abs(dx) < Math.abs(dy)) return;
      claimed = true;
      event.preventDefault();
      event.stopPropagation();
    }

    function onEnd(event: TouchEvent) {
      const direction = edge;
      const didClaim = claimed;
      edge = null;
      claimed = false;
      if (!direction || !didClaim) return;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < MIN_DX || Math.abs(dx) < Math.abs(dy) * 1.15) return;
      event.preventDefault();
      event.stopPropagation();
      if (direction === "back" && dx > 0) history.back();
      if (direction === "forward" && dx < 0) history.forward();
    }

    function onCancel() {
      edge = null;
      claimed = false;
    }

    document.addEventListener("touchstart", onStart, {
      capture: true,
      passive: true,
    });
    document.addEventListener("touchmove", onMove, {
      capture: true,
      passive: false,
    });
    document.addEventListener("touchend", onEnd, { capture: true });
    document.addEventListener("touchcancel", onCancel, { capture: true });
    return () => {
      document.removeEventListener("touchstart", onStart, { capture: true });
      document.removeEventListener("touchmove", onMove, { capture: true });
      document.removeEventListener("touchend", onEnd, { capture: true });
      document.removeEventListener("touchcancel", onCancel, { capture: true });
    };
  }, []);

  return null;
}
