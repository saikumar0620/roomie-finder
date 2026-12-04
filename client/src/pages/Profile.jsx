import { useState } from "react";
import { useAuthStore } from "../store/useAuthStore";
import { useUserListings } from "../hooks/useUserListings";
import { useFavoriteListings } from "../hooks/useFavoriteListings";
import { useFavorites } from "../hooks/useFavorites";
import { deleteListing, updateListing, getFilePreview, getMyVisits, updateVisitStatus } from "../services/listing.service";
import { getSavedSearches, deleteSavedSearch } from "../services/notification.service";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { getProfile } from "../services/profile.service";
import { sendVerificationCode, verifyEmailCode } from "../services/auth.service";
import { useUserRooms } from "../hooks/useExpenses";

export default function Profile() {
  const { user, checkAuth, deleteUserAccount } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: listings = [], refetch } = useUserListings();
  const { data: rooms = [] } = useUserRooms(!!user);
  const { data: favoriteListings = [] } = useFavoriteListings();
  const { removeFavorite, favorites } = useFavorites();
  const [activeTab, setActiveTab] = useState("listings");
  const [loadingId, setLoadingId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [qrItem, setQrItem] = useState(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [verifying, setVerifying] = useState(false);

  const handleSendVerification = async () => {
    setVerifying(true);
    try {
      await sendVerificationCode();
      setOtpSent(true);
      toast.success("6-digit verification code sent to your email!");
    } catch (err) {
      toast.error(err.message || "Failed to send verification code");
    } finally {
      setVerifying(false);
    }
  };

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    setVerifying(true);
    try {
      await verifyEmailCode(otpCode);
      await checkAuth();
      queryClient.invalidateQueries({ queryKey: ["listings"] });
      queryClient.invalidateQueries({ queryKey: ["roommates"] });
      setOtpSent(false);
      setOtpCode("");
      toast.success("Account verified! You now have the ✓ Verified badge.");
    } catch (err) {
      toast.error(err.message || "Invalid or expired code");
    } finally {
      setVerifying(false);
    }
  };

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.$id],
    queryFn: () => getProfile(user?.$id),
    enabled: !!user,
  });

  const { data: visitsData, refetch: refetchVisits } = useQuery({
    queryKey: ["myVisits", user?.$id],
    queryFn: getMyVisits,
    enabled: !!user,
  });

  const { data: savedSearches = [], refetch: refetchSearches } = useQuery({
    queryKey: ["savedSearches", user?.$id],
    queryFn: getSavedSearches,
    enabled: !!user,
  });

  const handleToggleAvailability = async (listing) => {
    try {
      await updateListing(listing.$id, { isAvailable: listing.isAvailable === false });
      toast.success(listing.isAvailable === false ? "Marked as Available!" : "Marked as Rented!");
      refetch();
      queryClient.invalidateQueries({ queryKey: ["listings"] });
    } catch (err) {
      toast.error(err?.message || "Could not update status");
    }
  };

  const handleDeleteSavedSearch = async (id) => {
    try {
      await deleteSavedSearch(id);
      toast.success("Alert removed");
      refetchSearches();
    } catch (err) {
      toast.error(err?.message || "Could not remove alert");
    }
  };

  const handleVisitAction = async (visitId, status) => {
    try {
      await updateVisitStatus(visitId, status);
      toast.success(`Visit ${status}!`);
      refetchVisits();
    } catch (err) {
      toast.error(err?.message || "Could not update visit");
    }
  };

  const handleDeleteClick = (id) => {
    setDeleteId(id);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    setLoadingId(deleteId);
    try {
      await deleteListing(deleteId);
      toast.success("Listing deleted");
      refetch();
      queryClient.invalidateQueries({ queryKey: ["listings"] });
    } catch {
      toast.error("Failed to delete");
    } finally {
      setLoadingId(null);
      setDeleteId(null);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await deleteUserAccount();
      queryClient.clear();
      toast.success("Your account has been deleted.");
      navigate("/signup", { replace: true });
    } catch (err) {
      toast.error(err?.message || "Failed to delete account");
    } finally {
      setDeletingAccount(false);
      setShowDeleteAccount(false);
    }
  };

  return (
    <>
    <div className="wrap fade-up pt-8 pb-14 sm:pt-12 sm:pb-16">
      {/* Profile card */}
      <div
        className="p-5 sm:p-8 mb-8 sm:mb-10"
        style={{
          background: "var(--sur)", border: "1px solid var(--bdr)",
          borderRadius: 20,
          boxShadow: "var(--sh2)",
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-6">
          <div className="flex items-center sm:items-start gap-4 sm:gap-6 flex-1 min-w-0">
            <div
              className="w-16 h-16 sm:w-20 sm:h-20 text-2xl sm:text-[2rem] shrink-0"
              style={{
                borderRadius: "50%",
                background: "linear-gradient(135deg, var(--p), var(--sec))",
                display: "flex", alignItems: "center", justifyContent: "center",
                color: "#fff", fontWeight: 700,
                backgroundImage: profile?.avatarId ? `url(${getFilePreview(profile.avatarId)})` : "none",
                backgroundSize: "cover", backgroundPosition: "center",
                boxShadow: "0 4px 16px var(--p-glow)",
              }}
            >
              {!profile?.avatarId && (user?.name?.charAt(0).toUpperCase() || "U")}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h1 className="text-xl sm:text-2xl m-0 break-words">{profile?.name || user?.name}</h1>
                {user?.isVerified ? (
                  <span
                    className="text-xs font-bold px-2.5 py-0.5 rounded-full"
                    style={{ background: "rgba(16,185,129,0.14)", color: "#059669" }}
                  >
                    ✓ Verified
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleSendVerification}
                    disabled={verifying}
                    className="text-xs font-semibold px-2.5 py-0.5 rounded-full border cursor-pointer"
                    style={{ background: "var(--p-l)", color: "var(--p)", borderColor: "var(--p)" }}
                  >
                    {verifying ? "Sending..." : "✓ Get Verified"}
                  </button>
                )}
              </div>
              <p className="text-sm sm:text-[0.9375rem] m-0 mb-3 break-all" style={{ color: "var(--tx2)" }}>
                {user?.email}
              </p>

              <div className="flex flex-wrap items-center gap-2 mb-3">
                {profile?.upiId ? (
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border"
                    style={{
                      background: "rgba(16,185,129,0.12)",
                      color: "#059669",
                      borderColor: "rgba(16,185,129,0.35)",
                    }}
                  >
                    💳 UPI: <strong>{profile.upiId}</strong>
                  </span>
                ) : (
                  <Link
                    to="/profile/edit"
                    className="no-underline inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold px-3.5 py-1.5 rounded-full border transition-transform hover:scale-[1.02]"
                    style={{
                      background: "var(--p-l)",
                      color: "var(--p)",
                      borderColor: "var(--p)",
                      boxShadow: "0 2px 10px var(--p-glow)",
                    }}
                  >
                    💳 + Add UPI ID for settlements →
                  </Link>
                )}
              </div>

              {otpSent && !user?.isVerified && (
                <form onSubmit={handleVerifyCode} className="flex flex-wrap items-center gap-2 mb-3">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Enter 6-digit code"
                    className="inp w-40 py-1.5 text-sm"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    required
                  />
                  <button type="submit" disabled={verifying} className="btn btn-p text-xs py-2 px-3">
                    {verifying ? "Checking..." : "Verify"}
                  </button>
                </form>
              )}

              {profile?.bio && (
                <p className="text-sm sm:text-[0.9375rem] leading-relaxed mb-3 break-words" style={{ color: "var(--tx)" }}>
                  {profile.bio}
                </p>
              )}

              {profile?.habits && (
                <div className="flex gap-2 flex-wrap">
                  {profile.habits.split(",").map(h => h.trim()).filter(Boolean).map((habit, i) => (
                    <span key={i} className="tag" style={{ background: "var(--sur2)" }}>{habit}</span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-row sm:flex-col gap-2.5 w-full sm:w-auto shrink-0 flex-wrap">
            <Link to="/profile/edit" className="btn btn-o flex-1 sm:flex-initial justify-center whitespace-nowrap" style={{ textDecoration: "none" }}>
              Edit Profile
            </Link>
            <Link to="/create" className="btn btn-p flex-1 sm:flex-initial justify-center whitespace-nowrap" style={{ textDecoration: "none" }}>
              + Post Room
            </Link>
            {(listings.length > 0 || rooms.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  if (listings.length > 0) {
                    const first = listings[0];
                    setQrItem({
                      title: first.title,
                      subtitle: "Scan to explore room details",
                      url: `${window.location.origin}/listing/${first.$id}`,
                    });
                  } else {
                    const firstRoom = rooms[0];
                    setQrItem({
                      title: `Join "${firstRoom.name}"`,
                      subtitle: `Scan to join expense room (${firstRoom.inviteCode})`,
                      url: `${window.location.origin}/expenses?inviteCode=${firstRoom.inviteCode}`,
                    });
                  }
                }}
                className="btn btn-o flex-1 sm:flex-initial justify-center whitespace-nowrap"
              >
                📲 Share QR
              </button>
            )}
          </div>
        </div>

        {/* Profile Completion & Quick Stats */}
        {(() => {
          const checks = [
            Boolean(profile?.name || user?.name),
            Boolean(profile?.bio?.trim()),
            Boolean(profile?.habits?.trim()),
            Boolean(profile?.avatarId),
            Boolean(profile?.upiId),
            Boolean(user?.isVerified),
          ];
          const pct = Math.round((checks.filter(Boolean).length / checks.length) * 100);
          return (
            <div className="mt-6 pt-5 border-t grid grid-cols-1 md:grid-cols-[1.4fr_1fr] gap-4 items-center" style={{ borderColor: "var(--bdr)" }}>
              <div>
                <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                  <span style={{ color: "var(--tx2)" }}>Profile Completion</span>
                  <span className="tabular-nums" style={{ color: pct === 100 ? "#10b981" : "var(--p)" }}>{pct}%</span>
                </div>
                <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: "var(--sur2)" }}>
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      background: pct === 100 ? "#10b981" : "linear-gradient(90deg, var(--p), var(--sec))",
                    }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl" style={{ background: "var(--sur2)" }}>
                  <div className="text-base font-bold tabular-nums">{listings.length}</div>
                  <div className="text-[11px]" style={{ color: "var(--tx2)" }}>Listings</div>
                </div>
                <div className="p-2.5 rounded-xl" style={{ background: "var(--sur2)" }}>
                  <div className="text-base font-bold tabular-nums">{favoriteListings.length}</div>
                  <div className="text-[11px]" style={{ color: "var(--tx2)" }}>Saved</div>
                </div>
                <div className="p-2.5 rounded-xl" style={{ background: "var(--sur2)" }}>
                  <div className="text-base font-bold tabular-nums">{rooms.length}</div>
                  <div className="text-[11px]" style={{ color: "var(--tx2)" }}>Rooms</div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 sm:gap-4 mb-6 overflow-x-auto" style={{ borderBottom: "1px solid var(--bdr)" }}>
        <button
          onClick={() => setActiveTab("listings")}
          className="whitespace-nowrap"
          style={{
            background: "none", border: "none", padding: "12px 14px",
            fontSize: "0.95rem", fontWeight: activeTab === "listings" ? 600 : 500,
            color: activeTab === "listings" ? "var(--p)" : "var(--tx2)",
            borderBottom: activeTab === "listings" ? "2px solid var(--p)" : "2px solid transparent",
            cursor: "pointer", display: "flex", alignItems: "center", gap: 8
          }}
        >
          My Listings
          <span style={{
            background: activeTab === "listings" ? "var(--p)" : "var(--bdr)",
            color: activeTab === "listings" ? "#fff" : "var(--tx2)",
            padding: "2px 8px", borderRadius: 12, fontSize: "0.75rem"
          }}>{listings.length}</span>
        </button>
        <button
          onClick={() => setActiveTab("favorites")}
          className="whitespace-nowrap"
          style={{
            background: "none", border: "none", padding: "12px 14px",
            fontSize: "0.95rem", fontWeight: activeTab === "favorites" ? 600 : 500,
            color: activeTab === "favorites" ? "var(--p)" : "var(--tx2)",
            borderBottom: activeTab === "favorites" ? "2px solid var(--p)" : "2px solid transparent",
            cursor: "pointer", display: "flex", alignItems: "center", gap: 8
          }}
        >
          Favorites
          <span style={{
            background: activeTab === "favorites" ? "var(--p)" : "var(--bdr)",
            color: activeTab === "favorites" ? "#fff" : "var(--tx2)",
            padding: "2px 8px", borderRadius: 12, fontSize: "0.75rem"
          }}>{favoriteListings.length}</span>
        </button>
        <button
          onClick={() => setActiveTab("visits")}
          className="whitespace-nowrap"
          style={{
            background: "none", border: "none", padding: "12px 14px",
            fontSize: "0.95rem", fontWeight: activeTab === "visits" ? 600 : 500,
            color: activeTab === "visits" ? "var(--p)" : "var(--tx2)",
            borderBottom: activeTab === "visits" ? "2px solid var(--p)" : "2px solid transparent",
            cursor: "pointer", display: "flex", alignItems: "center", gap: 8
          }}
        >
          Visits
          <span style={{
            background: activeTab === "visits" ? "var(--p)" : "var(--bdr)",
            color: activeTab === "visits" ? "#fff" : "var(--tx2)",
            padding: "2px 8px", borderRadius: 12, fontSize: "0.75rem"
          }}>{(visitsData?.incoming?.length || 0) + (visitsData?.outgoing?.length || 0)}</span>
        </button>
        <button
          onClick={() => setActiveTab("alerts")}
          className="whitespace-nowrap"
          style={{
            background: "none", border: "none", padding: "12px 14px",
            fontSize: "0.95rem", fontWeight: activeTab === "alerts" ? 600 : 500,
            color: activeTab === "alerts" ? "var(--p)" : "var(--tx2)",
            borderBottom: activeTab === "alerts" ? "2px solid var(--p)" : "2px solid transparent",
            cursor: "pointer", display: "flex", alignItems: "center", gap: 8
          }}
        >
          Alerts
          <span style={{
            background: activeTab === "alerts" ? "var(--p)" : "var(--bdr)",
            color: activeTab === "alerts" ? "#fff" : "var(--tx2)",
            padding: "2px 8px", borderRadius: 12, fontSize: "0.75rem"
          }}>{savedSearches.length}</span>
        </button>
      </div>

      {activeTab === "listings" && (
        <>
          {listings.length === 0 ? (
            <div style={{ textAlign: "center", padding: "64px 24px", background: "var(--sur)", borderRadius: 16, border: "1px solid var(--bdr)" }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>🏠</div>
              <p style={{ color: "var(--tx2)", fontSize: "0.9375rem" }}>You haven't posted any listings yet.</p>
              <Link to="/create" className="btn btn-p" style={{ textDecoration: "none", marginTop: 16, display: "inline-flex" }}>
                Post your first room
              </Link>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(280px, 100%), 1fr))", gap: 20 }}>
              {listings.map(l => {
                const imgSrc = l.images?.[0] ? getFilePreview(l.images[0]).toString() : "https://placehold.co/600x400/FFF1F2/E11D48?text=No+Image";
                return (
                  <div key={l.$id} className="card" style={{ padding: 0, overflow: "hidden" }}>
                    <div style={{ position: "relative", height: 160, width: "100%" }}>
                      <img src={imgSrc} alt={l.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      <button
                        type="button"
                        onClick={() => handleToggleAvailability(l)}
                        className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold border-0 cursor-pointer shadow-sm"
                        style={{
                          background: l.isAvailable === false ? "rgba(225,29,72,0.92)" : "rgba(16,185,129,0.92)",
                          color: "#fff",
                        }}
                        title="Click to toggle Available / Rented"
                      >
                        {l.isAvailable === false ? "🔴 Rented" : "🟢 Available"}
                      </button>
                    </div>
                    <div style={{ padding: "16px 20px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                      <h3 style={{ fontSize: "1rem", margin: 0, flex: 1, paddingRight: 8 }}>{l.title}</h3>
                      <span className="badge">₹{Number(l.rent).toLocaleString()}</span>
                    </div>
                    <p style={{ color: "var(--tx2)", fontSize: "0.8125rem", margin: "4px 0 0", display: "flex", alignItems: "center", gap: 4 }}>
                      📍 {l.location}
                    </p>
                  </div>
                  <div className="divider" style={{ margin: 0 }} />
                  <div style={{ padding: "12px 20px 16px", display: "flex", gap: 8 }}>
                    <Link to={`/edit/${l.$id}`} className="btn btn-o" style={{ textDecoration: "none", flex: 1, justifyContent: "center" }}>
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        setQrItem({
                          title: l.title,
                          subtitle: "Scan to explore room details",
                          url: `${window.location.origin}/listing/${l.$id}`,
                        })
                      }
                      className="btn btn-o px-3"
                      title="Show room QR code"
                    >
                      📲 QR
                    </button>
                    <button
                      onClick={() => handleDeleteClick(l.$id)}
                      disabled={loadingId === l.$id}
                      className="btn"
                      style={{
                        flex: 1, background: "rgba(225,29,72,0.08)", color: "var(--p)",
                        border: "1.5px solid rgba(225,29,72,0.15)",
                      }}
                    >
                      {loadingId === l.$id ? "..." : "Delete"}
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {activeTab === "favorites" && (
        <>
          {favoriteListings.length === 0 ? (
            <div style={{ textAlign: "center", padding: "64px 24px", background: "var(--sur)", borderRadius: 16, border: "1px solid var(--bdr)" }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>❤️</div>
              <p style={{ color: "var(--tx2)", fontSize: "0.9375rem" }}>You haven't added any listings to your favorites.</p>
              <Link to="/" className="btn btn-p" style={{ textDecoration: "none", marginTop: 16, display: "inline-flex" }}>
                Browse rooms
              </Link>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(280px, 100%), 1fr))", gap: 20 }}>
              {favoriteListings.map(l => {
                // Find the favorite document ID to be able to remove it
                const favoriteDoc = favorites.find(f => f.listingId === l.$id);
                const imgSrc = l.images?.[0] ? getFilePreview(l.images[0]).toString() : "https://placehold.co/600x400/FFF1F2/E11D48?text=No+Image";
                return (
                  <div key={l.$id} className="card" style={{ padding: 0, overflow: "hidden" }}>
                    <div style={{ position: "relative", height: 160, width: "100%" }}>
                      <img src={imgSrc} alt={l.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      <button
                        type="button"
                        onClick={() => handleToggleAvailability(l)}
                        className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold border-0 cursor-pointer shadow-sm"
                        style={{
                          background: l.isAvailable === false ? "rgba(225,29,72,0.92)" : "rgba(16,185,129,0.92)",
                          color: "#fff",
                        }}
                        title="Click to toggle Available / Rented"
                      >
                        {l.isAvailable === false ? "🔴 Rented" : "🟢 Available"}
                      </button>
                    </div>
                    <div style={{ padding: "16px 20px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                        <h3 style={{ fontSize: "1rem", margin: 0, flex: 1, paddingRight: 8 }}>{l.title}</h3>
                        <span className="badge">₹{Number(l.rent).toLocaleString()}</span>
                      </div>
                      <p style={{ color: "var(--tx2)", fontSize: "0.8125rem", margin: "4px 0 0", display: "flex", alignItems: "center", gap: 4 }}>
                        📍 {l.location}
                      </p>
                    </div>
                    <div className="divider" style={{ margin: 0 }} />
                    <div style={{ padding: "12px 20px 16px", display: "flex", gap: 10 }}>
                      <Link to={`/listing/${l.$id}`} className="btn btn-o" style={{ textDecoration: "none", flex: 1, justifyContent: "center" }}>
                        View
                      </Link>
                      <button
                        onClick={() => favoriteDoc && removeFavorite({ docId: favoriteDoc.$id })}
                        className="btn"
                        style={{
                          flex: 1, background: "rgba(225,29,72,0.08)", color: "var(--p)",
                          border: "1.5px solid rgba(225,29,72,0.15)",
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {activeTab === "visits" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="card p-5">
            <h3 className="text-base font-bold m-0 mb-3">Incoming Visit Requests</h3>
            {!visitsData?.incoming?.length ? (
              <p className="text-sm m-0" style={{ color: "var(--tx2)" }}>No incoming visit requests yet.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {visitsData.incoming.map((v) => (
                  <div key={v.id} className="p-3.5 rounded-xl border" style={{ background: "var(--sur2)", borderColor: "var(--bdr)" }}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <strong className="text-sm truncate">{v.listing?.title || "Room"}</strong>
                      <span className="badge text-[11px] capitalize">{v.status}</span>
                    </div>
                    <div className="text-xs mb-1" style={{ color: "var(--tx2)" }}>
                      From: <strong>{v.requester?.name}</strong> • {new Date(v.visitDate).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </div>
                    {v.note && <p className="text-xs m-0 mb-2 italic" style={{ color: "var(--tx3)" }}>&ldquo;{v.note}&rdquo;</p>}
                    {v.status === "pending" && (
                      <div className="flex gap-2 mt-2">
                        <button type="button" onClick={() => handleVisitAction(v.id, "accepted")} className="btn btn-p text-xs py-1.5 px-3">
                          Accept ✓
                        </button>
                        <button type="button" onClick={() => handleVisitAction(v.id, "declined")} className="btn btn-o text-xs py-1.5 px-3">
                          Decline ✕
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-5">
            <h3 className="text-base font-bold m-0 mb-3">Your Requested Visits</h3>
            {!visitsData?.outgoing?.length ? (
              <p className="text-sm m-0" style={{ color: "var(--tx2)" }}>You haven&apos;t requested any visits yet.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {visitsData.outgoing.map((v) => (
                  <div key={v.id} className="p-3.5 rounded-xl border" style={{ background: "var(--sur2)", borderColor: "var(--bdr)" }}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <Link to={`/listing/${v.listing?.id}`} className="text-sm font-semibold no-underline hover:underline truncate" style={{ color: "var(--tx)" }}>
                        {v.listing?.title || "Room"}
                      </Link>
                      <span
                        className="text-[11px] font-bold px-2.5 py-0.5 rounded-full capitalize"
                        style={{
                          background: v.status === "accepted" ? "rgba(16,185,129,0.14)" : "var(--p-l)",
                          color: v.status === "accepted" ? "#059669" : "var(--p)",
                        }}
                      >
                        {v.status}
                      </span>
                    </div>
                    <div className="text-xs" style={{ color: "var(--tx2)" }}>
                      Host: {v.owner?.name} • {new Date(v.visitDate).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "alerts" && (
        <div>
          {savedSearches.length === 0 ? (
            <div className="card p-10 text-center">
              <div className="text-4xl mb-3">🔔</div>
              <p className="text-sm m-0 mb-4" style={{ color: "var(--tx2)" }}>
                You haven&apos;t saved any search alerts yet.
              </p>
              <Link to="/" className="btn btn-p no-underline inline-flex">
                Create a Search Alert
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {savedSearches.map((s) => (
                <div key={s.id} className="card p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate" style={{ color: "var(--tx)" }}>
                      🔔 {s.label}
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: "var(--tx2)" }}>
                      Saved {new Date(s.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const loc = s.filters?.location ? `?location=${encodeURIComponent(s.filters.location)}` : "";
                        navigate(`/${loc}`);
                      }}
                      className="btn btn-o text-xs py-1.5 px-3"
                    >
                      Run
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedSearch(s.id)}
                      className="btn btn-o text-xs py-1.5 px-2.5"
                      style={{ color: "var(--p)" }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {deleteId && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 100, padding: 24, animation: "fadeUp 0.2s ease"
        }}>
          <div className="auth-card fade-up" style={{ textAlign: "center", padding: "32px 24px" }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>🗑️</div>
            <h2 style={{ fontSize: "1.25rem", margin: "0 0 8px" }}>Delete Listing?</h2>
            <p style={{ color: "var(--tx2)", fontSize: "0.875rem", marginBottom: 24 }}>
              This action cannot be undone. Are you sure you want to permanently remove this room listing?
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
              <button className="btn btn-o" onClick={() => setDeleteId(null)}>Cancel</button>
              <button className="btn btn-p" style={{ background: "var(--p)" }} onClick={confirmDelete}>
                {loadingId === deleteId ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Danger Zone */}
      <div
        className="mt-10 p-5 sm:p-6 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{
          background: "var(--sur)",
          borderColor: "rgba(225,29,72,0.22)",
        }}
      >
        <div>
          <h3 className="text-base font-bold m-0 mb-1" style={{ color: "var(--p)" }}>
            Delete Account
          </h3>
          <p className="text-xs sm:text-sm m-0" style={{ color: "var(--tx2)" }}>
            Permanently delete your profile, listings, messages, and all account data.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowDeleteAccount(true)}
          className="btn text-sm px-4 py-2.5 shrink-0 justify-center"
          style={{
            background: "rgba(225,29,72,0.1)",
            color: "var(--p)",
            border: "1px solid rgba(225,29,72,0.3)",
          }}
        >
          🗑️ Delete My Account
        </button>
      </div>
    </div>

      {showDeleteAccount && (
        <div
          onClick={() => !deletingAccount && setShowDeleteAccount(false)}
          className="modal-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-6"
          style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-pop w-full sm:w-[420px] rounded-t-3xl sm:rounded-2xl text-center px-6 pt-3 sm:pt-8"
            style={{
              background: "var(--sur)",
              border: "1px solid var(--bdr)",
              boxShadow: "var(--sh3)",
              paddingBottom: "calc(24px + env(safe-area-inset-bottom, 0px))",
            }}
          >
            <div
              className="sm:hidden w-10 h-1 rounded-full mx-auto mb-5"
              style={{ background: "var(--bdr)" }}
            />
            <div style={{ fontSize: 44, marginBottom: 12 }}>⚠️</div>
            <h2 style={{ fontSize: "1.25rem", margin: "0 0 8px", color: "var(--tx)" }}>
              Delete Your Account?
            </h2>
            <p style={{ color: "var(--tx2)", fontSize: "0.875rem", marginBottom: 22 }}>
              This permanently removes your profile, room listings, and chat history. This action cannot be undone.
            </p>
            <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 justify-center">
              <button
                type="button"
                className="btn btn-o w-full sm:w-auto justify-center py-3 sm:py-2.5 px-6"
                disabled={deletingAccount}
                onClick={() => setShowDeleteAccount(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-p w-full sm:w-auto justify-center py-3 sm:py-2.5 px-6"
                disabled={deletingAccount}
                onClick={handleDeleteAccount}
              >
                {deletingAccount ? "Deleting..." : "Yes, Delete Account"}
              </button>
            </div>
          </div>
        </div>
      )}

      {qrItem && (
        <div
          onClick={() => setQrItem(null)}
          className="modal-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-6"
          style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-pop w-full sm:w-[400px] rounded-t-3xl sm:rounded-2xl text-center px-6 pt-4 sm:pt-7"
            style={{
              background: "var(--sur)",
              border: "1px solid var(--bdr)",
              boxShadow: "var(--sh3)",
              paddingBottom: "calc(24px + env(safe-area-inset-bottom, 0px))",
            }}
          >
            <div className="sm:hidden w-10 h-1 rounded-full mx-auto mb-4" style={{ background: "var(--bdr)" }} />
            <h3 className="text-lg font-bold m-0 mb-1">{qrItem.title}</h3>
            <p className="text-xs mb-4" style={{ color: "var(--tx2)" }}>
              {qrItem.subtitle}
            </p>
            {(listings.length > 1 || rooms.length > 0) && (
              <select
                className="inp text-xs py-2 mb-4"
                value={qrItem.url}
                onChange={(e) => {
                  const val = e.target.value;
                  const matchListing = listings.find((l) => `${window.location.origin}/listing/${l.$id}` === val);
                  if (matchListing) {
                    setQrItem({
                      title: matchListing.title,
                      subtitle: "Scan to explore room details",
                      url: val,
                    });
                    return;
                  }
                  const matchRoom = rooms.find((r) => `${window.location.origin}/expenses?inviteCode=${r.inviteCode}` === val);
                  if (matchRoom) {
                    setQrItem({
                      title: `Join "${matchRoom.name}"`,
                      subtitle: `Scan to join expense room (${matchRoom.inviteCode})`,
                      url: val,
                    });
                  }
                }}
              >
                {listings.map((l) => (
                  <option key={l.$id} value={`${window.location.origin}/listing/${l.$id}`}>
                    🏠 Room: {l.title}
                  </option>
                ))}
                {rooms.map((r) => (
                  <option key={r.id} value={`${window.location.origin}/expenses?inviteCode=${r.inviteCode}`}>
                    💰 Join Expense Room: {r.name}
                  </option>
                ))}
              </select>
            )}
            <div className="flex justify-center mb-4">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=210x210&data=${encodeURIComponent(qrItem.url)}`}
                alt="Share QR Code"
                className="rounded-xl border p-2 bg-white"
                style={{ width: 204, height: 204, borderColor: "var(--bdr)" }}
              />
            </div>
            <div className="flex gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${qrItem.title} — ${qrItem.url}`)}`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-p flex-1 justify-center text-xs sm:text-sm py-2.5 no-underline"
              >
                💬 WhatsApp
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(qrItem.url);
                  toast.success("Link copied!");
                }}
                className="btn btn-o flex-1 justify-center text-xs sm:text-sm py-2.5"
              >
                📋 Copy
              </button>
              <button
                type="button"
                onClick={() => setQrItem(null)}
                className="btn btn-o text-xs sm:text-sm py-2.5 px-3"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}