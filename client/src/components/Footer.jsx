import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/useAuthStore";
import { useThemeStore } from "../store/useThemeStore";
import InstallAppPrompt from "./InstallAppPrompt";

const POPULAR_CITIES = ["Hyderabad", "Bengaluru", "Visakhapatnam", "Pune", "Chennai", "Delhi"];

export default function Footer() {
  const { user } = useAuthStore();
  const { darkMode, toggleTheme } = useThemeStore();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  // Keep full-height chat threads distraction-free
  if (/^\/chat\/[^/]+/.test(pathname)) {
    return null;
  }

  const handleCityClick = (city) => {
    navigate(`/?location=${encodeURIComponent(city)}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer
      className="mt-12 border-t pb-24 md:pb-8"
      style={{
        background: "var(--sur)",
        borderColor: "var(--bdr)",
      }}
    >
      <div className="wrap pt-8 sm:pt-10">
        {/* Top Interactive Discovery Strip */}
        <div
          className="p-4 sm:p-5 rounded-2xl border mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4"
          style={{
            background: "var(--sur2)",
            borderColor: "var(--bdr)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider mr-1" style={{ color: "var(--tx2)" }}>
              📍 Explore Cities:
            </span>
            {POPULAR_CITIES.map((city) => (
              <button
                key={city}
                type="button"
                onClick={() => handleCityClick(city)}
                className="text-xs font-semibold px-3 py-1.5 rounded-full border cursor-pointer transition-all hover:scale-[1.03]"
                style={{
                  background: "var(--sur)",
                  color: "var(--tx)",
                  borderColor: "var(--bdr)",
                }}
              >
                {city}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <InstallAppPrompt />
            <button
              type="button"
              onClick={toggleTheme}
              className="btn btn-o text-xs py-1.5 px-3"
              aria-label="Toggle color theme"
            >
              {darkMode ? "☀️ Light Mode" : "🌙 Dark Mode"}
            </button>
            <button
              type="button"
              onClick={scrollToTop}
              className="btn btn-p text-xs py-1.5 px-3.5"
            >
              ↑ Top
            </button>
          </div>
        </div>

        {/* Main Columns */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 pb-8 border-b" style={{ borderColor: "var(--bdr)" }}>
          {/* Brand */}
          <div className="col-span-2 sm:col-span-1">
            <Link to="/" onClick={scrollToTop} className="inline-flex items-center gap-2 no-underline mb-2.5">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center text-sm"
                style={{
                  background: "linear-gradient(135deg, var(--p), var(--sec))",
                  boxShadow: "0 3px 10px var(--p-glow)",
                }}
              >
                🏠
              </div>
              <span className="grad-text font-bold text-base tracking-tight">
                Roomie Finder
              </span>
            </Link>
            <p className="text-xs leading-relaxed m-0 mb-3" style={{ color: "var(--tx2)" }}>
              Find nearby rooms, match with verified roommates, and split bills with zero-fee UPI.
            </p>
            <div className="flex flex-wrap gap-1.5">
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                style={{ background: "rgba(16,185,129,0.12)", color: "#059669" }}
              >
                ✓ OTP Verified
              </span>
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                style={{ background: "var(--p-l)", color: "var(--p)" }}
              >
                ✨ AI Powered
              </span>
            </div>
          </div>

          {/* Discover */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider m-0 mb-3" style={{ color: "var(--tx)" }}>
              Discover
            </h4>
            <ul className="list-none p-0 m-0 flex flex-col gap-2 text-xs sm:text-sm">
              <li>
                <Link to="/" onClick={scrollToTop} className="no-underline hover:underline" style={{ color: "var(--tx2)" }}>
                  Explore Rooms
                </Link>
              </li>
              <li>
                <Link to="/roommates" onClick={scrollToTop} className="no-underline hover:underline" style={{ color: "var(--tx2)" }}>
                  Find Roommates
                </Link>
              </li>
              <li>
                <Link to={user ? "/create" : "/login"} onClick={scrollToTop} className="no-underline hover:underline" style={{ color: "var(--tx2)" }}>
                  Post a Room
                </Link>
              </li>
            </ul>
          </div>

          {/* Shared Living */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider m-0 mb-3" style={{ color: "var(--tx)" }}>
              Shared Living
            </h4>
            <ul className="list-none p-0 m-0 flex flex-col gap-2 text-xs sm:text-sm">
              <li>
                <Link to={user ? "/expenses" : "/login"} onClick={scrollToTop} className="no-underline hover:underline" style={{ color: "var(--tx2)" }}>
                  Split Expenses &amp; UPI
                </Link>
              </li>
              <li>
                <Link to={user ? "/expenses" : "/login"} onClick={scrollToTop} className="no-underline hover:underline" style={{ color: "var(--tx2)" }}>
                  Room Chore Board
                </Link>
              </li>
              <li>
                <Link to={user ? "/inbox" : "/login"} onClick={scrollToTop} className="no-underline hover:underline" style={{ color: "var(--tx2)" }}>
                  Real-Time Inbox
                </Link>
              </li>
            </ul>
          </div>

          {/* Account */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider m-0 mb-3" style={{ color: "var(--tx)" }}>
              Account
            </h4>
            <ul className="list-none p-0 m-0 flex flex-col gap-2 text-xs sm:text-sm">
              {user ? (
                <>
                  <li>
                    <Link to="/profile" onClick={scrollToTop} className="no-underline hover:underline" style={{ color: "var(--tx2)" }}>
                      My Profile &amp; QR
                    </Link>
                  </li>
                  <li>
                    <Link to="/profile/edit" onClick={scrollToTop} className="no-underline hover:underline" style={{ color: "var(--tx2)" }}>
                      Add UPI ID
                    </Link>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <Link to="/login" onClick={scrollToTop} className="no-underline hover:underline" style={{ color: "var(--tx2)" }}>
                      Sign In
                    </Link>
                  </li>
                  <li>
                    <Link to="/signup" onClick={scrollToTop} className="no-underline hover:underline" style={{ color: "var(--tx2)" }}>
                      Create Account
                    </Link>
                  </li>
                </>
              )}
              <li>
                <Link to="/forgot-password" onClick={scrollToTop} className="no-underline hover:underline" style={{ color: "var(--tx2)" }}>
                  Reset Password
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Live Dot */}
        <div className="pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs" style={{ color: "var(--tx3)" }}>
          <span>© {new Date().getFullYear()} Roomie Finder. Built for hassle-free shared living.</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
            Real-time Socket.IO &amp; P2P UPI Ready
          </span>
        </div>
      </div>
    </footer>
  );
}
