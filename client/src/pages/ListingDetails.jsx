import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getListingById, getFilePreview, reportListing, requestVisit, getListingAiInsights } from "../services/listing.service";
import FavoriteButton from "../components/FavoriteButton";
import { getOrCreateConversation } from "../services/chat.service";
import { useAuthStore } from "../store/useAuthStore";
import ImageCarousel from "../components/ImageCarousel";
import toast from "react-hot-toast";

const REPORT_REASONS = [
  "Fake or scam listing",
  "Wrong price or location",
  "Already rented",
  "Inappropriate content",
  "Other",
];

const AMENITY_ICONS = {
  WiFi: "📶",
  AC: "❄️",
  Gym: "🏋️",
  Parking: "🚗",
  "Attached Washroom": "🚿",
  "Washing Machine": "🧺",
  "Power Backup": "⚡",
  Geyser: "♨️",
  Balcony: "🪴",
};

const GUEST_PREVIEW_KEY = "roomie_guest_viewed_ids";
const GUEST_PREVIEW_LIMIT = 3;

const getGuestViewedIds = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(GUEST_PREVIEW_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
};

export default function ListingDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuthStore();
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState("");
  const [reporting, setReporting] = useState(false);
  const [showVisitModal, setShowVisitModal] = useState(false);
  const [visitDate, setVisitDate] = useState("");
  const [visitNote, setVisitNote] = useState("");
  const [requestingVisit, setRequestingVisit] = useState(false);
  const [aiInsights, setAiInsights] = useState(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState(null);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e) => {
      if (e.key === "Escape") setLightboxIdx(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIdx]);

  const handleRunAiCheck = async () => {
    setLoadingAi(true);
    try {
      const res = await getListingAiInsights(id);
      setAiInsights(res);
    } catch (err) {
      toast.error(err?.message || "Could not analyze listing right now");
    } finally {
      setLoadingAi(false);
    }
  };

  const handleAskQuestion = async (question) => {
    if (!user) {
      navigate("/login");
      return;
    }
    try {
      const convo = await getOrCreateConversation(user.$id, data.userId, id);
      navigate(`/chat/${convo.$id}?prefill=${encodeURIComponent(question)}`);
    } catch {
      toast.error("Could not open chat");
    }
  };

  const handleVisitSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate("/login");
      return;
    }
    if (!visitDate) {
      toast.error("Please select a date and time");
      return;
    }
    setRequestingVisit(true);
    try {
      const res = await requestVisit(id, new Date(visitDate).toISOString(), visitNote);
      toast.success("Visit request sent to owner!");
      setShowVisitModal(false);
      setVisitDate("");
      setVisitNote("");
      if (res?.conversationId) {
        navigate(`/chat/${res.conversationId}`);
      }
    } catch (err) {
      toast.error(err?.message || "Failed to send visit request");
    } finally {
      setRequestingVisit(false);
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate("/login");
      return;
    }
    setReporting(true);
    try {
      await reportListing(id, reportReason, reportDetails);
      toast.success("Listing reported. Thank you for keeping the community safe.");
      setShowReportModal(false);
      setReportDetails("");
    } catch (err) {
      toast.error(err?.message || "Failed to submit report");
    } finally {
      setReporting(false);
    }
  };

  const { data, isLoading } = useQuery({
    queryKey: ["listing", id],
    queryFn: () => getListingById(id),
  });

  useEffect(() => {
    if (!data?.$id) return;
    try {
      const key = "roomie_recently_viewed";
      const existing = JSON.parse(localStorage.getItem(key) || "[]");
      const entry = {
        $id: data.$id,
        title: data.title,
        rent: data.rent,
        location: data.location,
        image: data.images?.[0] ? getFilePreview(data.images[0]).toString() : "",
      };
      const next = [entry, ...existing.filter((item) => item.$id !== data.$id)].slice(0, 5);
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, [data]);

  const handleContact = async () => {
    if (!user) { navigate("/login"); return; }
    try {
      const convo = await getOrCreateConversation(user.$id, data.userId, data.$id);
      navigate(`/chat/${convo.$id}`);
    } catch (err) {
      toast.error(err?.message || "Could not start conversation");
    }
  };

  const guestViewedIds = !authLoading && !user ? getGuestViewedIds() : [];
  const guestLimitReached =
    !authLoading &&
    !user &&
    !!id &&
    guestViewedIds.length >= GUEST_PREVIEW_LIMIT &&
    !guestViewedIds.includes(id);

  useEffect(() => {
    if (authLoading || user || !id) return;
    try {
      const existing = getGuestViewedIds();
      if (!existing.includes(id) && existing.length < GUEST_PREVIEW_LIMIT) {
        localStorage.setItem(GUEST_PREVIEW_KEY, JSON.stringify([...existing, id]));
      }
    } catch {
      // ignore storage errors
    }
  }, [authLoading, user, id]);

  if (guestLimitReached) {
    return (
      <div className="wrap py-12 sm:py-16 flex justify-center">
        <div className="auth-card fade-up text-center" style={{ maxWidth: 460 }}>
          <div
            className="w-12 h-12 rounded-2xl mx-auto mb-4 flex items-center justify-center text-white text-xl"
            style={{
              background: "linear-gradient(135deg, var(--p), var(--sec))",
              boxShadow: "0 4px 16px var(--p-glow)",
            }}
          >
            🔒
          </div>
          <span className="badge mb-3">Free Preview Limit (3/3)</span>
          <h1 className="text-xl font-bold m-0 mb-2" style={{ color: "var(--tx)" }}>
            Create a free account to keep exploring
          </h1>
          <p className="text-sm m-0 mb-6 leading-relaxed" style={{ color: "var(--tx2)" }}>
            You&apos;ve viewed 3 rooms as a guest. Register or log in for free to unlock unlimited room details, AI Deal Check, and direct chat with owners.
          </p>
          <div className="flex flex-col gap-2.5">
            <Link to="/signup" className="btn btn-p w-full justify-center no-underline py-2.5 text-sm">
              Create Free Account
            </Link>
            <Link to="/login" className="btn btn-o w-full justify-center no-underline py-2.5 text-sm">
              Login
            </Link>
            <Link to="/" className="btn btn-ghost w-full justify-center no-underline py-2 text-xs">
              ← Back to Explore
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading) return (
    <div className="wrap" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <div className="skel" style={{ height: 420, borderRadius: 16, marginBottom: 24 }} />
      <div className="skel" style={{ height: 32, width: "50%", marginBottom: 12 }} />
      <div className="skel" style={{ height: 20, width: "30%", marginBottom: 24 }} />
      <div className="skel" style={{ height: 100 }} />
    </div>
  );

  if (!data) return (
    <div className="wrap py-16 text-center max-w-md mx-auto">
      <div className="text-5xl mb-4">🏚️</div>
      <h2 className="text-xl font-bold mb-2">Listing not found</h2>
      <p className="text-sm mb-6" style={{ color: "var(--tx2)" }}>
        This room may have been removed or the link is invalid.
      </p>
      <Link to="/" className="btn btn-p no-underline inline-flex">
        Browse rooms
      </Link>
    </div>
  );

  const images = (data.images || []).map((imgId) => getFilePreview(imgId).toString());

  return (
    <div className="wrap fade-up" style={{ paddingTop: 40, paddingBottom: 60, maxWidth: 1080 }}>
      {/* Image carousel */}
      {images.length > 0 && (
        <div className="mb-8 relative">
          <ImageCarousel
            images={images}
            alt={data.title}
            height="h-[260px] sm:h-[420px]"
            rounded="rounded-2xl"
            showThumbnails
          />
          <button
            type="button"
            onClick={() => setLightboxIdx(0)}
            className="absolute top-3 left-3 z-20 px-3 py-1.5 rounded-full text-xs font-semibold text-white border-0 cursor-pointer"
            style={{ background: "rgba(0,0,0,0.62)", backdropFilter: "blur(6px)" }}
          >
            🔍 Fullscreen ({images.length})
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-8 items-start">
        <div className="min-w-0">
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 16, alignItems: "flex-start", marginBottom: 24 }}>
            <div>
              <h1 style={{ fontSize: "1.75rem", margin: "0 0 6px" }}>{data.title}</h1>
              <p style={{ color: "var(--tx2)", fontSize: "0.9375rem", margin: 0, display: "flex", alignItems: "center", gap: 6 }}>
                📍 {data.location}
              </p>
            </div>
            <FavoriteButton listingId={data.$id} />
          </div>

          {/* Mobile-only summary + share card */}
          <div className="lg:hidden card p-4 mb-6 flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="text-xs font-medium" style={{ color: "var(--tx2)" }}>Monthly Rent</div>
                <div className="text-2xl font-extrabold tabular-nums" style={{ color: "var(--p)" }}>
                  ₹{data.rent?.toLocaleString()}
                </div>
              </div>
              {data.isAvailable === false ? (
                <span className="badge font-bold">Rented</span>
              ) : (
                <span
                  className="text-xs font-bold px-2.5 py-1 rounded-full"
                  style={{ background: "rgba(16,185,129,0.14)", color: "#059669" }}
                >
                  Available
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              {data.preferences && (
                <span className="tag py-1 px-2.5 capitalize">👤 {data.preferences}</span>
              )}
              {data.furnishing && (
                <span className="tag py-1 px-2.5">🛋️ {data.furnishing}</span>
              )}
              {data.deposit !== null && data.deposit !== undefined && (
                <span className="tag py-1 px-2.5 tabular-nums">
                  Deposit ₹{Number(data.deposit).toLocaleString()}
                </span>
              )}
              {data.availableFrom && (
                <span className="tag py-1 px-2.5">
                  📅 From {new Date(data.availableFrom).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t" style={{ borderColor: "var(--bdr)" }}>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Check out this room on Roomie Finder: ${data.title} (₹${data.rent?.toLocaleString()}/mo) - ${window.location.href}`)}`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-o text-xs py-2 justify-center no-underline"
              >
                💬 WhatsApp
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(window.location.href);
                  toast.success("Listing link copied!");
                }}
                className="btn btn-o text-xs py-2 justify-center"
              >
                📋 Copy Link
              </button>
            </div>
          </div>

          {/* Amenities */}
          {data.amenities && data.amenities.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: "1.0625rem", marginBottom: 12 }}>Amenities</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {data.amenities.split(",").map(a => a.trim()).filter(Boolean).map(amenity => (
                  <span key={amenity} style={{
                    background: "var(--sur)", border: "1px solid var(--bdr)",
                    padding: "10px 14px", borderRadius: 12, fontSize: "0.875rem",
                    display: "flex", alignItems: "center", gap: 8
                  }}>
                    <span>{AMENITY_ICONS[amenity] || "✓"}</span>
                    <span className="truncate">{amenity}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* House Rules */}
          {Array.isArray(data.houseRules) && data.houseRules.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: "1.0625rem", marginBottom: 12 }}>House Rules</h2>
              <div className="flex flex-wrap gap-2">
                {data.houseRules.map((rule) => (
                  <span key={rule} className="tag text-xs py-1.5 px-3">
                    🏠 {rule}
                  </span>
                ))}
              </div>
            </div>
          )}

      {/* Description */}
      <div style={{ background: "var(--sur)", border: "1px solid var(--bdr)", borderRadius: 16, padding: "20px 24px", marginBottom: 24 }}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold" style={{ color: "var(--tx)" }}>
              Host: {data.ownerName || "Owner"}
            </span>
            {data.ownerVerified && (
              <span
                className="text-xs font-bold px-2.5 py-0.5 rounded-full"
                style={{ background: "rgba(16,185,129,0.14)", color: "#059669" }}
              >
                ✓ Verified Host
              </span>
            )}
          </div>
          {data.ownerResponseLabel && (
            <span className="text-xs font-medium px-2.5 py-1 rounded-full" style={{ background: "var(--sur2)", color: "var(--tx2)" }}>
              💬 {data.ownerResponseLabel}
            </span>
          )}
        </div>
        {data.description && (
          <>
            <h2 style={{ fontSize: "1.0625rem", margin: "12px 0 8px" }}>About this place</h2>
            <p style={{ color: "var(--tx2)", lineHeight: 1.7, margin: 0, fontSize: "0.9375rem", whiteSpace: "pre-wrap" }}>{data.description}</p>
          </>
        )}
      </div>

      {/* AI Deal & Hidden-Cost Analyzer */}
      <div
        className="mb-6 p-5 sm:p-6 rounded-2xl border"
        style={{ background: "var(--sur)", borderColor: "var(--bdr)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold m-0 flex items-center gap-2">
              ✨ AI Deal &amp; Hidden-Cost Check
            </h2>
            <p className="text-xs sm:text-sm m-0 mt-1" style={{ color: "var(--tx2)" }}>
              Compares this rent against local rooms in our database and spots missing utilities.
            </p>
          </div>
          {!aiInsights && (
            <button
              type="button"
              onClick={handleRunAiCheck}
              disabled={loadingAi}
              className="btn btn-p text-xs sm:text-sm py-2 px-4"
            >
              {loadingAi ? "Analyzing..." : "✨ Analyze Deal"}
            </button>
          )}
        </div>

        {aiInsights && (
          <div className="mt-4 pt-4 border-t flex flex-col gap-3" style={{ borderColor: "var(--bdr)" }}>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="text-xs font-bold px-3 py-1 rounded-full"
                style={{
                  background:
                    aiInsights.priceVerdict === "Great Deal"
                      ? "rgba(16,185,129,0.14)"
                      : aiInsights.priceVerdict === "Above Average"
                      ? "rgba(245,158,11,0.16)"
                      : "var(--p-l)",
                  color:
                    aiInsights.priceVerdict === "Great Deal"
                      ? "#059669"
                      : aiInsights.priceVerdict === "Above Average"
                      ? "#d97706"
                      : "var(--p)",
                }}
              >
                {aiInsights.priceVerdict}
              </span>
              <span className="text-sm" style={{ color: "var(--tx)" }}>
                {aiInsights.summary}
              </span>
            </div>

            {aiInsights.hiddenCostAlerts?.length > 0 && (
              <div className="p-3.5 rounded-xl" style={{ background: "var(--sur2)" }}>
                <div className="text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: "var(--tx2)" }}>
                  Hidden Cost Alerts
                </div>
                <ul className="m-0 pl-4 text-xs sm:text-sm space-y-1" style={{ color: "var(--tx2)" }}>
                  {aiInsights.hiddenCostAlerts.map((alert, idx) => (
                    <li key={idx}>{alert}</li>
                  ))}
                </ul>
              </div>
            )}

            {aiInsights.smartQuestions?.length > 0 && user?.$id !== data.userId && (
              <div>
                <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "var(--tx2)" }}>
                  1-Tap Questions to Ask Host
                </div>
                <div className="flex flex-wrap gap-2">
                  {aiInsights.smartQuestions.map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleAskQuestion(q)}
                      className="text-left text-xs px-3 py-1.5 rounded-xl border cursor-pointer transition-colors"
                      style={{
                        background: "var(--sur2)",
                        color: "var(--tx)",
                        borderColor: "var(--bdr)",
                      }}
                    >
                      💬 {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Map View */}
      {(data.location || (data.latitude && data.longitude)) && (
        <div style={{ background: "var(--sur)", border: "1px solid var(--bdr)", borderRadius: 16, padding: "24px", marginBottom: 24 }}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 style={{ fontSize: "1.0625rem", margin: 0 }}>
              {data.latitude && data.longitude ? "📍 Exact Location Map" : "Location Map"}
            </h2>
            <a
              href={
                data.latitude && data.longitude
                  ? `https://www.google.com/maps?q=${data.latitude},${data.longitude}`
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.location)}`
              }
              target="_blank"
              rel="noreferrer"
              className="btn btn-o text-xs py-1.5 px-3 no-underline"
            >
              Open in Maps ↗
            </a>
          </div>
          <div style={{ width: "100%", height: 300, borderRadius: 12, overflow: "hidden", background: "var(--sur2)" }}>
            <iframe
              title="Listing Location Map"
              width="100%"
              height="100%"
              style={{ border: 0 }}
              loading="lazy"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
              src={
                data.latitude && data.longitude
                  ? `https://maps.google.com/maps?q=${data.latitude},${data.longitude}&t=&z=16&ie=UTF8&iwloc=&output=embed`
                  : `https://maps.google.com/maps?q=${encodeURIComponent(data.location)}&t=&z=13&ie=UTF8&iwloc=&output=embed`
              }
            />
          </div>
        </div>
      )}

      {/* Mobile CTA + Visit + Report */}
      {user?.$id !== data.userId && (
        <div className="flex lg:hidden flex-col sm:flex-row gap-3 pb-4">
          <button onClick={handleContact} className="btn btn-p flex-1" style={{ padding: "14px", fontSize: "1rem" }}>
            💬 Contact Owner
          </button>
          <button
            type="button"
            onClick={() => (user ? setShowVisitModal(true) : navigate("/login"))}
            className="btn btn-o sm:w-auto"
            style={{ padding: "14px 20px", fontSize: "0.9375rem" }}
          >
            📅 Request Visit
          </button>
          <button
            type="button"
            onClick={() => (user ? setShowReportModal(true) : navigate("/login"))}
            className="btn btn-o sm:w-auto"
            style={{ padding: "14px 20px", fontSize: "0.9375rem" }}
          >
            🚩 Report
          </button>
        </div>
      )}
        </div>

        {/* Sticky Desktop Summary Sidebar */}
        <aside className="hidden lg:block lg:sticky lg:top-24">
          <div className="card p-6 flex flex-col gap-4" style={{ boxShadow: "var(--sh2)" }}>
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-xs font-medium" style={{ color: "var(--tx2)" }}>Monthly Rent</div>
                <div className="text-3xl font-extrabold tabular-nums" style={{ color: "var(--p)" }}>
                  ₹{data.rent?.toLocaleString()}
                </div>
              </div>
              {data.isAvailable === false ? (
                <span className="badge font-bold">Rented</span>
              ) : (
                <span
                  className="text-xs font-bold px-2.5 py-1 rounded-full"
                  style={{ background: "rgba(16,185,129,0.14)", color: "#059669" }}
                >
                  Available
                </span>
              )}
            </div>

            {data.preferences && (
              <div className="p-3 rounded-xl flex items-center justify-between text-xs" style={{ background: "var(--sur2)" }}>
                <span style={{ color: "var(--tx2)" }}>Preferred Roommate</span>
                <strong className="capitalize" style={{ color: "var(--tx)" }}>{data.preferences}</strong>
              </div>
            )}
            {data.deposit !== null && data.deposit !== undefined && (
              <div className="p-3 rounded-xl flex items-center justify-between text-xs" style={{ background: "var(--sur2)" }}>
                <span style={{ color: "var(--tx2)" }}>Security Deposit</span>
                <strong className="tabular-nums" style={{ color: "var(--tx)" }}>₹{Number(data.deposit).toLocaleString()}</strong>
              </div>
            )}
            {data.furnishing && (
              <div className="p-3 rounded-xl flex items-center justify-between text-xs" style={{ background: "var(--sur2)" }}>
                <span style={{ color: "var(--tx2)" }}>Furnishing</span>
                <strong style={{ color: "var(--tx)" }}>{data.furnishing}</strong>
              </div>
            )}
            {data.availableFrom && (
              <div className="p-3 rounded-xl flex items-center justify-between text-xs" style={{ background: "var(--sur2)" }}>
                <span style={{ color: "var(--tx2)" }}>Available From</span>
                <strong style={{ color: "var(--tx)" }}>{new Date(data.availableFrom).toLocaleDateString("en-IN", { dateStyle: "medium" })}</strong>
              </div>
            )}

            <div className="p-3 rounded-xl flex items-center justify-between text-xs" style={{ background: "var(--sur2)" }}>
              <span style={{ color: "var(--tx2)" }}>Host</span>
              <strong style={{ color: "var(--tx)" }}>
                {data.ownerName || "Owner"} {data.ownerVerified ? "✓" : ""}
              </strong>
            </div>

            {user?.$id !== data.userId ? (
              <div className="flex flex-col gap-2.5 pt-1">
                <button onClick={handleContact} className="btn btn-p w-full py-3.5 text-sm">
                  💬 Contact Owner
                </button>
                <button
                  type="button"
                  onClick={() => (user ? setShowVisitModal(true) : navigate("/login"))}
                  className="btn btn-o w-full py-3 text-sm"
                >
                  📅 Request Room Visit
                </button>
                <button
                  type="button"
                  onClick={() => (user ? setShowReportModal(true) : navigate("/login"))}
                  className="btn btn-ghost w-full py-2 text-xs"
                >
                  🚩 Report Listing
                </button>
              </div>
            ) : (
              <Link to={`/edit/${data.$id}`} className="btn btn-o w-full py-3 text-sm no-underline justify-center">
                ✏️ Edit Your Listing
              </Link>
            )}

            <div className="grid grid-cols-2 gap-2 pt-2 border-t" style={{ borderColor: "var(--bdr)" }}>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Check out this room on Roomie Finder: ${data.title} (₹${data.rent?.toLocaleString()}/mo) - ${window.location.href}`)}`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-o text-xs py-2 justify-center no-underline"
              >
                💬 WhatsApp
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(window.location.href);
                  toast.success("Listing link copied!");
                }}
                className="btn btn-o text-xs py-2 justify-center"
              >
                📋 Copy Link
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Fullscreen Photo Lightbox */}
      {lightboxIdx !== null && images.length > 0 && (
        <div
          onClick={() => setLightboxIdx(null)}
          className="modal-backdrop fixed inset-0 z-[120] flex flex-col items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.9)", backdropFilter: "blur(6px)" }}
        >
          <div className="w-full max-w-4xl flex items-center justify-between text-white mb-3">
            <span className="text-xs sm:text-sm font-semibold">
              {lightboxIdx + 1} / {images.length} — {data.title}
            </span>
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              className="btn btn-o text-xs py-1.5 px-3 text-white border-white/30"
            >
              Close ✕
            </button>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl h-[65vh] flex items-center justify-center"
          >
            <img
              src={images[lightboxIdx]}
              alt={`${data.title} ${lightboxIdx + 1}`}
              className="max-h-full max-w-full object-contain rounded-xl"
            />
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setLightboxIdx((lightboxIdx - 1 + images.length) % images.length)}
                  className="absolute left-2 w-10 h-10 rounded-full text-white text-xl border-0 cursor-pointer"
                  style={{ background: "rgba(0,0,0,0.6)" }}
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIdx((lightboxIdx + 1) % images.length)}
                  className="absolute right-2 w-10 h-10 rounded-full text-white text-xl border-0 cursor-pointer"
                  style={{ background: "rgba(0,0,0,0.6)" }}
                >
                  ›
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {showVisitModal && (
        <div
          style={{
            position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
            background: "rgba(0,0,0,0.45)", backdropFilter: "blur(4px)",
            display: "flex", alignItems: "center", justifyContent: "center",
            zIndex: 100, padding: 20,
          }}
        >
          <div className="auth-card fade-up" style={{ width: "100%", maxWidth: 420, padding: 24 }}>
            <h3 style={{ margin: "0 0 6px", fontSize: "1.15rem" }}>Schedule a Room Visit</h3>
            <p style={{ color: "var(--tx2)", fontSize: "0.8125rem", marginBottom: 16 }}>
              Pick a convenient time — we&apos;ll send this directly to the owner in chat and email.
            </p>
            <form onSubmit={handleVisitSubmit} className="flex flex-col gap-3">
              <div>
                <label className="lbl">Preferred Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  className="inp text-sm"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="lbl">Note (optional)</label>
                <textarea
                  className="inp text-sm"
                  rows={3}
                  placeholder="e.g., I work nearby and can visit after 6 PM"
                  value={visitNote}
                  onChange={(e) => setVisitNote(e.target.value)}
                />
              </div>
              <div className="flex gap-2 justify-end mt-2">
                <button type="button" className="btn btn-o" onClick={() => setShowVisitModal(false)}>
                  Cancel
                </button>
                <button type="submit" disabled={requestingVisit} className="btn btn-p">
                  {requestingVisit ? "Sending..." : "Send Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showReportModal && (
        <div
          style={{
            position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
            background: "rgba(0,0,0,0.45)", backdropFilter: "blur(4px)",
            display: "flex", alignItems: "center", justifyContent: "center",
            zIndex: 100, padding: 20,
          }}
        >
          <div className="auth-card fade-up" style={{ width: "100%", maxWidth: 420, padding: 24 }}>
            <h3 style={{ margin: "0 0 6px", fontSize: "1.15rem" }}>Report Listing</h3>
            <p style={{ color: "var(--tx2)", fontSize: "0.8125rem", marginBottom: 16 }}>
              Help keep Roomie Finder safe and accurate.
            </p>
            <form onSubmit={handleReportSubmit} className="flex flex-col gap-3">
              <div>
                <label className="lbl">Reason</label>
                <select
                  className="inp text-sm"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                >
                  {REPORT_REASONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="lbl">Additional Details (optional)</label>
                <textarea
                  className="inp text-sm"
                  rows={3}
                  placeholder="Share any helpful context..."
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                />
              </div>
              <div className="flex gap-2 justify-end mt-2">
                <button type="button" className="btn btn-o" onClick={() => setShowReportModal(false)}>
                  Cancel
                </button>
                <button type="submit" disabled={reporting} className="btn btn-p">
                  {reporting ? "Submitting..." : "Submit Report"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}