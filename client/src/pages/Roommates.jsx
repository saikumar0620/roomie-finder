import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { getRoommatesWanted, getProfile, getMatchInsight } from "../services/profile.service";
import { getFilePreview } from "../services/listing.service";
import { useAuthStore } from "../store/useAuthStore";
import { useNavigate } from "react-router-dom";
import { getOrCreateConversation } from "../services/chat.service";

export default function Roommates() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [aiInsightsMap, setAiInsightsMap] = useState({});
  const [loadingFitFor, setLoadingFitFor] = useState(null);

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ["roommates", verifiedOnly],
    queryFn: () => getRoommatesWanted(verifiedOnly),
  });

  const { data: myProfile } = useQuery({
    queryKey: ["profile", user?.$id],
    queryFn: () => getProfile(user?.$id),
    enabled: !!user,
  });

  const calculateMatch = (theirHabitsStr) => {
    if (!myProfile?.habits || !theirHabitsStr) return null;
    const myHabits = myProfile.habits.split(",").map(h => h.trim().toLowerCase()).filter(Boolean);
    const theirHabits = theirHabitsStr.split(",").map(h => h.trim().toLowerCase()).filter(Boolean);
    
    if (myHabits.length === 0 && theirHabits.length === 0) return null;
    if (myHabits.length === 0 || theirHabits.length === 0) return 0;
    
    const intersection = myHabits.filter(h => theirHabits.includes(h)).length;
    const union = new Set([...myHabits, ...theirHabits]).size;
    
    return Math.round((intersection / union) * 100);
  };

  const handleContact = async (targetUserId, prefill = "") => {
    if (!user) { navigate("/login"); return; }
    try {
      const convo = await getOrCreateConversation(user.$id, targetUserId, "general");
      navigate(prefill ? `/chat/${convo.$id}?prefill=${encodeURIComponent(prefill)}` : `/chat/${convo.$id}`);
    } catch (err) {
      toast.error(err?.message || "Could not start conversation");
    }
  };

  const handleAnalyzeFit = async (targetUserId) => {
    if (!user) { navigate("/login"); return; }
    setLoadingFitFor(targetUserId);
    try {
      const insight = await getMatchInsight(targetUserId);
      setAiInsightsMap((prev) => ({ ...prev, [targetUserId]: insight }));
    } catch (err) {
      toast.error(err?.message || "Could not analyze compatibility");
    } finally {
      setLoadingFitFor(null);
    }
  };

  return (
    <div className="wrap" style={{ paddingTop: 40, paddingBottom: 60 }}>
      {/* Hero */}
      <div className="fade-up" style={{ textAlign: "center", marginBottom: 40 }}>
        <span className="badge" style={{ marginBottom: 12 }}>🙋‍♂️ Find a Roommate</span>
        <h1 style={{ fontSize: "clamp(1.75rem, 4vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.04em", margin: "12px 0 8px" }}>
          Looking for a place to stay
        </h1>
        <p style={{ color: "var(--tx2)", fontSize: "1rem", maxWidth: 480, margin: "0 auto" }}>
          Have an extra room? Browse through people who are actively looking for a roommate.
        </p>
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => setVerifiedOnly((v) => !v)}
            className="text-xs sm:text-sm font-semibold px-4 py-1.5 rounded-full cursor-pointer border transition-all"
            style={{
              background: verifiedOnly ? "rgba(16,185,129,0.14)" : "var(--sur)",
              color: verifiedOnly ? "#059669" : "var(--tx2)",
              borderColor: verifiedOnly ? "#10b981" : "var(--bdr)",
            }}
          >
            ✓ Verified Roommates Only
          </button>
        </div>
      </div>

      {isLoading && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(280px, 100%), 1fr))", gap: 24 }}>
          {[...Array(4)].map((_, i) => (
            <div key={i} className="skel" style={{ height: 280, borderRadius: 20 }} />
          ))}
        </div>
      )}

      {!isLoading && profiles.length === 0 && (
        <div style={{ textAlign: "center", padding: "80px 24px" }}>
          <div style={{ fontSize: 56, marginBottom: 16 }}>🦗</div>
          <h2 style={{ fontSize: "1.25rem", marginBottom: 8 }}>No one is looking right now</h2>
          <p style={{ color: "var(--tx2)", fontSize: "0.875rem" }}>
            Check back later to see if anyone needs a room.
          </p>
        </div>
      )}

      <div className="fade-up" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(280px, 100%), 1fr))", gap: 24 }}>
        {profiles.map(prof => {
          const matchPercent = calculateMatch(prof.habits);
          
          return (
            <div key={prof.$id} className="card" style={{ padding: 0, display: "flex", flexDirection: "column", position: "relative" }}>
              
              <div style={{ padding: 24, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 20 }}>
                  <div style={{
                    width: 72, height: 72, borderRadius: "50%", flexShrink: 0,
                    background: "linear-gradient(135deg, var(--p), var(--sec))",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: "#fff", fontSize: "1.5rem", fontWeight: 700,
                    backgroundImage: prof.avatarId ? `url(${getFilePreview(prof.avatarId)})` : "none",
                    backgroundSize: "cover", backgroundPosition: "center",
                    boxShadow: "0 4px 12px var(--p-glow)"
                  }}>
                    {!prof.avatarId && "U"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 style={{ margin: "0 0 4px", fontSize: "1.125rem", fontWeight: 700, color: "var(--tx)" }}>
                        {prof.name ? prof.name : `Roommate ${prof.userId.slice(-4)}`}
                      </h3>
                      {matchPercent !== null && (
                        <span
                          className="shrink-0 text-xs font-bold px-2.5 py-1 rounded-full"
                          style={{
                            background: matchPercent >= 70 ? "rgba(16,185,129,0.14)" : "var(--p-l)",
                            color: matchPercent >= 70 ? "#059669" : "var(--p)",
                          }}
                        >
                          {matchPercent}% Match
                        </span>
                      )}
                    </div>
                    <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--tx2)", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span>📍 Seeking a Room</span>
                      {prof.isVerified && (
                        <span
                          className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                          style={{ background: "rgba(16,185,129,0.14)", color: "#059669" }}
                        >
                          ✓ Verified
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
                  <div>
                    <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--tx3)", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em" }}>Looking for</p>
                    <p style={{ margin: "4px 0 0", fontSize: "0.875rem", fontWeight: 600, color: "var(--tx)" }}>Room</p>
                  </div>
                  <div>
                    <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--tx3)", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em" }}>Profile</p>
                    <p style={{ margin: "4px 0 0", fontSize: "0.875rem", fontWeight: 600, color: "var(--tx)" }}>Verified</p>
                  </div>
                </div>

                {prof.habits && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {prof.habits.split(",").map(h => h.trim()).filter(Boolean).slice(0, 3).map(habit => (
                      <span key={habit} className="tag" style={{ fontSize: "0.75rem", padding: "4px 8px", background: "var(--sur2)" }}>
                        {habit}
                      </span>
                    ))}
                    {prof.habits.split(",").filter(Boolean).length > 3 && (
                      <span style={{ fontSize: "0.75rem", color: "var(--p)", fontWeight: 600, padding: "4px 4px" }}>
                        +{prof.habits.split(",").filter(Boolean).length - 3} more
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="divider" style={{ margin: 0 }} />
              
              <div style={{ padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--sur2)" }}>
                <div>
                  {matchPercent !== null ? (
                    <div style={{
                      fontSize: "0.875rem", fontWeight: 700,
                      color: matchPercent > 50 ? "var(--p)" : "var(--tx2)", display: "flex", alignItems: "center", gap: 6,
                    }}>
                      {matchPercent > 0 && <span className="glow-pulse" style={{ display: "inline-block" }}>✨</span>} 
                      {matchPercent}% Match
                    </div>
                  ) : (
                    <span style={{ fontSize: "0.8125rem", color: "var(--tx3)" }}>No matching data</span>
                  )}
                </div>

                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {user?.$id !== prof.userId ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleAnalyzeFit(prof.userId)}
                        disabled={loadingFitFor === prof.userId}
                        className="btn btn-o text-xs py-1.5 px-3"
                      >
                        {loadingFitFor === prof.userId ? "..." : "✨ AI Fit"}
                      </button>
                      <button
                        onClick={() => handleContact(prof.userId)}
                        style={{
                          width: 40, height: 40, borderRadius: "50%", border: "none",
                          background: "linear-gradient(135deg, var(--p), var(--sec))", color: "#fff",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          cursor: "pointer", boxShadow: "0 4px 12px var(--p-glow)", transition: "transform 0.2s"
                        }}
                        onMouseEnter={e => e.currentTarget.style.transform = "scale(1.05)"}
                        onMouseLeave={e => e.currentTarget.style.transform = "scale(1)"}
                      >
                        💬
                      </button>
                    </>
                  ) : (
                    <div style={{ fontSize: "0.8125rem", color: "var(--tx3)", fontWeight: 500, padding: "8px 0" }}>This is you</div>
                  )}
                </div>
              </div>

              {aiInsightsMap[prof.userId] && (
                <div className="p-4 border-t text-xs flex flex-col gap-2" style={{ borderColor: "var(--bdr)", background: "var(--sur)" }}>
                  <div className="flex items-center justify-between">
                    <span className="font-bold" style={{ color: "var(--p)" }}>
                      ✨ {aiInsightsMap[prof.userId].score}% Living Fit
                    </span>
                  </div>
                  <ul className="m-0 pl-4 space-y-0.5" style={{ color: "var(--tx)" }}>
                    {aiInsightsMap[prof.userId].sharedStrengths?.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                  <p className="m-0" style={{ color: "var(--tx2)" }}>
                    <strong>Note:</strong> {aiInsightsMap[prof.userId].frictionPoint}
                  </p>
                  {aiInsightsMap[prof.userId].icebreaker && (
                    <button
                      type="button"
                      onClick={() => handleContact(prof.userId, aiInsightsMap[prof.userId].icebreaker)}
                      className="btn btn-p text-xs py-1.5 px-3 w-full justify-center mt-1"
                    >
                      💬 Send AI Icebreaker
                    </button>
                  )}
                </div>
              )}
            </div>
          );})}
      </div>
    </div>
  );
}
