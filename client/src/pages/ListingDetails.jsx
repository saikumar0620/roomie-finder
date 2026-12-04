import { useState } from "react";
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

export default function ListingDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();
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

  const handleContact = async () => {
    if (!user) { navigate("/login"); return; }
    try {
      const convo = await getOrCreateConversation(user.$id, data.userId, data.$id);
      navigate(`/chat/${convo.$id}`);
    } catch (err) {
      toast.error(err?.message || "Could not start conversation");
    }
  };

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
    <div className="wrap fade-up" style={{ paddingTop: 40, paddingBottom: 60, maxWidth: 860 }}>
      {/* Image carousel */}
      {images.length > 0 && (
        <div className="mb-8">
          <ImageCarousel
            images={images}
            alt={data.title}
            height="h-[260px] sm:h-[420px]"
            rounded="rounded-2xl"
            showThumbnails
          />
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 16, alignItems: "flex-start", marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: "1.75rem", margin: "0 0 6px" }}>{data.title}</h1>
          <p style={{ color: "var(--tx2)", fontSize: "0.9375rem", margin: 0, display: "flex", alignItems: "center", gap: 6 }}>
            📍 {data.location}
          </p>
        </div>
        <FavoriteButton listingId={data.$id} />
      </div>

      {/* Stats row */}
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 28 }}>
        <div style={{ background: "linear-gradient(135deg, var(--p), var(--sec))", borderRadius: 14, padding: "16px 24px", color: "#fff", minWidth: 140 }}>
          <div style={{ fontSize: "0.75rem", opacity: 0.8, marginBottom: 4 }}>Monthly Rent</div>
          <div style={{ fontSize: "1.5rem", fontWeight: 700 }}>₹{data.rent?.toLocaleString()}</div>
        </div>
        {data.preferences && (
          <div style={{ background: "var(--sur2)", borderRadius: 14, padding: "16px 24px", border: "1px solid var(--bdr)", minWidth: 140 }}>
            <div style={{ fontSize: "0.75rem", color: "var(--tx2)", marginBottom: 4 }}>Preference</div>
            <div style={{ fontSize: "1.125rem", fontWeight: 600, color: "var(--tx)", textTransform: "capitalize" }}>{data.preferences}</div>
          </div>
        )}
      </div>

      {/* Amenities */}
      {data.amenities && data.amenities.length > 0 && (
        <div style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: "1.0625rem", marginBottom: 12 }}>Amenities</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {data.amenities.split(",").map(a => a.trim()).filter(Boolean).map(amenity => (
              <span key={amenity} style={{
                background: "var(--sur)", border: "1px solid var(--bdr)",
                padding: "8px 16px", borderRadius: 20, fontSize: "0.875rem",
                display: "flex", alignItems: "center", gap: 6
              }}>
                <span style={{ color: "var(--p)" }}>✓</span> {amenity}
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

      {/* CTA + Visit + Report */}
      {user?.$id !== data.userId && (
        <div className="flex flex-col sm:flex-row gap-3">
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