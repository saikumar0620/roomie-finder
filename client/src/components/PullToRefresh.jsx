import { useEffect, useRef, useState } from "react";

const TRIGGER_PX = 78;

export default function PullToRefresh() {
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef(null);
  const pullingRef = useRef(false);

  useEffect(() => {
    const onTouchStart = (e) => {
      if ((window.scrollY || 0) > 2 || refreshing) return;
      startYRef.current = e.touches[0]?.clientY ?? null;
      pullingRef.current = false;
    };

    const onTouchMove = (e) => {
      if (startYRef.current === null || refreshing) return;
      if ((window.scrollY || 0) > 2) {
        startYRef.current = null;
        setPullPx(0);
        return;
      }
      const currentY = e.touches[0]?.clientY ?? startYRef.current;
      const diff = currentY - startYRef.current;
      if (diff > 12) {
        pullingRef.current = true;
        setPullPx(Math.min(diff * 0.55, 110));
      } else if (pullingRef.current) {
        setPullPx(0);
      }
    };

    const onTouchEnd = () => {
      if (!pullingRef.current) {
        startYRef.current = null;
        return;
      }
      if (pullPx >= TRIGGER_PX) {
        setRefreshing(true);
        setPullPx(56);
        window.location.reload();
      } else {
        setPullPx(0);
      }
      startYRef.current = null;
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
  }, [pullPx, refreshing]);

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
