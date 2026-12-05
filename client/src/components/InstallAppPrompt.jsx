import { useEffect, useState } from "react";
import toast from "react-hot-toast";

export default function InstallAppPrompt({ fullWidth = false, compact = false, floating = false }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const isStandalone =
    typeof window !== "undefined" &&
    (window.matchMedia?.("(display-mode: standalone)")?.matches ||
      window.navigator?.standalone === true);

  const isIos =
    typeof navigator !== "undefined" &&
    /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  if (isStandalone || (floating && dismissed)) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        toast.success("Roomie Finder installed!");
      }
      setDeferredPrompt(null);
      return;
    }
    setShowIosGuide(true);
  };

  return (
    <>
      {floating ? (
        <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-4 sm:left-6 z-40 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleInstallClick}
            aria-label="Install Roomie Finder app"
            title="Install App"
            className="btn btn-p glow-pulse rounded-full py-2 px-3.5 text-xs font-semibold shadow-lg ring-2 ring-rose-400/30 flex items-center gap-1.5"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="animate-bounce"
            >
              <path d="M12 3v12" />
              <path d="m7 10 5 5 5-5" />
              <path d="M5 20h14" />
            </svg>
            <span>Install</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss install button"
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs border shadow-sm cursor-pointer"
            style={{
              background: "var(--sur)",
              color: "var(--tx2)",
              borderColor: "var(--bdr)",
            }}
          >
            ✕
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`btn btn-p glow-pulse text-xs font-semibold rounded-full whitespace-nowrap ring-2 ring-rose-400/25 ${
            fullWidth ? "w-full justify-center py-2.5 px-4 text-sm" : compact ? "py-1.5 px-3" : "py-2 px-4"
          }`}
        >
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
          </span>
          <span>{compact ? "📲 Install" : "📲 Install App"}</span>
        </button>
      )}

      {showIosGuide && (
        <div
          onClick={() => setShowIosGuide(false)}
          className="modal-backdrop fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-6"
          style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-pop w-full sm:w-[400px] rounded-t-3xl sm:rounded-2xl px-6 pt-4 sm:pt-7 text-left"
            style={{
              background: "var(--sur)",
              border: "1px solid var(--bdr)",
              boxShadow: "var(--sh3)",
              paddingBottom: "calc(24px + env(safe-area-inset-bottom, 0px))",
            }}
          >
            <div className="sm:hidden w-10 h-1 rounded-full mx-auto mb-4" style={{ background: "var(--bdr)" }} />
            <div className="flex items-center gap-3 mb-3">
              <img src="/icon-home.png" alt="Roomie Finder" className="w-11 h-11 rounded-xl" />
              <div>
                <h3 className="text-base font-bold m-0">Add Roomie Finder to Home Screen</h3>
                <p className="text-xs m-0" style={{ color: "var(--tx2)" }}>
                  Use it like a native app with pull-to-refresh
                </p>
              </div>
            </div>

            {isIos ? (
              <ol className="text-xs sm:text-sm space-y-2 pl-5 my-4" style={{ color: "var(--tx)" }}>
                <li>Tap the <strong>Share</strong> icon (square with <strong>↑</strong>) in Safari.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> in the top-right corner.</li>
              </ol>
            ) : (
              <ol className="text-xs sm:text-sm space-y-2 pl-5 my-4" style={{ color: "var(--tx)" }}>
                <li>Open the browser menu (<strong>⋮</strong> in Chrome/Edge).</li>
                <li>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li>
                <li>Confirm <strong>Install</strong> to launch it from your home screen.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="btn btn-p w-full py-2.5 text-sm justify-center"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
