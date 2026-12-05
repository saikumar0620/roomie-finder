import { useEffect, useRef, useState } from "react";

const TRIGGER_PX = 78;

export default function PullToRefresh() {
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef(null);
  const startXRef = useRef(null);
  const pullingRef = useRef(false);
  const pullPxRef = useRef(0);
  const refreshingRef = useRef(false);

  useEffect(() => {
    const onTouchStart = (e) => {
      if ((window.scrollY || 0) > 2 || refreshingRef.current) return;
      startYRef.current = e.touches[0]?.clientY ?? null;
      startXRef.current = e.touches[0]?.clientX ?? null;
      pullingRef.current = false;
    };

    const onTouchMove = (e) => {
      if (startYRef.current === null || refreshingRef.current) return;
      if ((window.scrollY || 0) > 2) {
        startYRef.current = null;
        startXRef.current = null;
        pullPxRef.current = 0;
        setPullPx(0);
        return;
      }
      const currentY = e.touches[0]?.clientY ?? startYRef.current;
      const currentX = e.touches[0]?.clientX ?? startXRef.current ?? 0;
      const diffY = currentY - startYRef.current;
      const diffX = Math.abs(currentX - (startXRef.current ?? currentX));

      if (!pullingRef.current && diffX > Math.abs(diffY)) {
        startYRef.current = null;
        startXRef.current = null;
        return;
      }

      if (diffY > 12) {
        pullingRef.current = true;
        const next = Math.min(diffY * 0.55, 110);
        pullPxRef.current = next;
        setPullPx(next);
      } else if (pullingRef.current) {
        pullPxRef.current = 0;
        setPullPx(0);
      }
    };

    const onTouchEnd = () => {
      if (!pullingRef.current) {
        startYRef.current = null;
        startXRef.current = null;
        return;
      }
      if (pullPxRef.current >= TRIGGER_PX) {
        refreshingRef.current = true;
        setRefreshing(true);
        pullPxRef.current = 56;
        setPullPx(56);
        window.location.reload();
      } else {
        pullPxRef.current = 0;
        setPullPx(0);
      }
      startYRef.current = null;
      startXRef.current = null;
      pullingRef.current = false;
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  if (pullPx <= 0 && !refreshing) return null;

  const ready = pullPx >= TRIGGER_PX;

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[80] pointer-events-none transition-transform duration-150"
      style={{ top: `${Math.min(16 + pullPx * 0.5, 72)}px` }}
    >
      <div
        className="px-3.5 py-1.5 rounded-full text-xs font-semibold border shadow-md flex items-center gap-1.5"
        style={{
          background: "var(--sur)",
          color: ready || refreshing ? "var(--p)" : "var(--tx2)",
          borderColor: ready || refreshing ? "var(--p)" : "var(--bdr)",
        }}
      >
        <span className={refreshing ? "inline-block animate-spin" : ""}>
          {refreshing ? "↻" : ready ? "↻" : "↓"}
        </span>
        <span>
          {refreshing ? "Refreshing..." : ready ? "Release to refresh" : "Pull to refresh"}
        </span>
      </div>
    </div>
  );
}
