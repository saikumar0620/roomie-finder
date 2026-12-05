import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/useAuthStore";

const DISMISS_KEY = "roomie_guest_prompt_dismissed";
const PROMPT_DELAY_MS = 90_000;
const AUTH_PATHS = ["/login", "/signup", "/forgot-password", "/reset-password"];

export default function GuestRegisterPrompt() {
  const { user, loading } = useAuthStore();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const isAuthRoute = AUTH_PATHS.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (loading || user || isAuthRoute) return;

    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      // ignore storage errors
    }

    const timer = window.setTimeout(() => {
      try {
        if (sessionStorage.getItem(DISMISS_KEY) === "1") return;
      } catch {
        // ignore storage errors
      }
      setOpen(true);
    }, PROMPT_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [loading, user, isAuthRoute]);

  const dismiss = () => {
    setOpen(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  const goTo = (path) => {
    dismiss();
    navigate(path);
  };

  if (!open || user || isAuthRoute) return null;

  return (
    <div
      onClick={dismiss}
      className="modal-backdrop fixed inset-0 z-[105] flex items-end sm:items-center justify-center p-0 sm:p-6"
      style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-pop w-full sm:w-[420px] rounded-t-3xl sm:rounded-2xl px-6 pt-4 sm:pt-7 text-center"
        style={{
          background: "var(--sur)",
          border: "1px solid var(--bdr)",
          boxShadow: "var(--sh3)",
          paddingBottom: "calc(24px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div
          className="sm:hidden w-10 h-1 rounded-full mx-auto mb-4"
          style={{ background: "var(--bdr)" }}
        />
        <div
          className="w-12 h-12 rounded-2xl mx-auto mb-3.5 flex items-center justify-center text-white"
          style={{
            background: "linear-gradient(135deg, var(--p), var(--sec))",
            boxShadow: "0 4px 16px var(--p-glow)",
          }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <line x1="19" y1="8" x2="19" y2="14" />
            <line x1="22" y1="11" x2="16" y2="11" />
          </svg>
        </div>
        <h3 className="text-lg font-bold m-0 mb-1.5" style={{ color: "var(--tx)" }}>
          Finding a room or roommate?
        </h3>
        <p className="text-xs sm:text-sm m-0 mb-5 leading-relaxed" style={{ color: "var(--tx2)" }}>
          Create a free account in 15 seconds to unlock unlimited listings, save favorites, get price alerts, and message owners directly.
        </p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => goTo("/signup")}
            className="btn btn-p w-full py-2.5 text-sm justify-center"
          >
            Create Free Account
          </button>
          <button
            type="button"
            onClick={() => goTo("/login")}
            className="btn btn-o w-full py-2.5 text-sm justify-center"
          >
            Login
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="btn btn-ghost w-full py-2 text-xs justify-center"
          >
            Continue browsing
          </button>
        </div>
      </div>
    </div>
  );
}
