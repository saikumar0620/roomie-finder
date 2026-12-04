import { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useListings } from "../hooks/useListings";
import { useAuthStore } from "../store/useAuthStore";
import { useUserRooms, useRoomDashboard } from "../hooks/useExpenses";
import { calculateNetBalances } from "../utils/expenseMath";
import { getPublicSocket } from "../services/socket";
import { createSavedSearch } from "../services/notification.service";
import ListingCard from "../components/ListingCard";
import Filters from "../components/Filters";
import ListingSkeleton from "../components/ListingSkeleton";
import ListingsMapView from "../components/ListingsMapView";

const FEATURED_AREAS = [
  { name: "Koramangala", city: "Bangalore", icon: "🌆" },
  { name: "Indiranagar", city: "Bangalore", icon: "☕" },
  { name: "HSR Layout", city: "Bangalore", icon: "🌳" },
  { name: "Madhapur", city: "Hyderabad", icon: "💼" },
  { name: "Visakhapatnam", city: "Vizag", icon: "🏖️" },
  { name: "Bandra", city: "Mumbai", icon: "🌊" },
];

export default function Home() {
  const { user } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlLocation = searchParams.get("location") || "";
  const [filters, setFilters] = useState({});
  const effectiveFilters = useMemo(
    () => (urlLocation ? { ...filters, location: urlLocation } : filters),
    [filters, urlLocation]
  );
  const [locatingNearby, setLocatingNearby] = useState(false);
  const [viewMode, setViewMode] = useState("grid");
  const [showStickyBar, setShowStickyBar] = useState(false);
  const [newListingsCount, setNewListingsCount] = useState(0);
  const [recentlyViewed] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("roomie_recently_viewed") || "[]");
    } catch {
      return [];
    }
  });
  const listingsTopRef = useRef(null);
  const revealSectionRef = useRef(null);
  const queryClient = useQueryClient();

  const { data: myRooms = [] } = useUserRooms(!!user);
  const firstRoom = myRooms[0] || null;
  const { data: firstRoomDash } = useRoomDashboard(firstRoom?.id);
  const flatGlance = useMemo(() => {
    if (!firstRoom || !firstRoomDash || !user?.$id) return null;
    const balances = calculateNetBalances(firstRoomDash.expenses || [], firstRoomDash.shares || []);
    const myBalance = Math.round((balances[user.$id] || 0) * 100) / 100;
    const pendingChores = (firstRoomDash.chores || []).filter((c) => !c.isDone).length;
    const pendingShopping = (firstRoomDash.shoppingItems || []).filter((i) => !i.isBought).length;
    return {
      roomName: firstRoom.name,
      myBalance,
      pendingChores,
      pendingShopping,
    };
  }, [firstRoom, firstRoomDash, user]);

  useEffect(() => {
    let lastY = window.scrollY || 0;
    const onScroll = () => {
      const y = window.scrollY || 0;
      if (y <= 360) {
        setShowStickyBar(false);
      } else if (y < lastY - 6) {
        setShowStickyBar(true);
      } else if (y > lastY + 6) {
        setShowStickyBar(false);
      }
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const el = revealSectionRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const { data, isLoading, isError, error, fetchNextPage, hasNextPage, isFetchingNextPage, refetch } = useListings(effectiveFilters);

  useEffect(() => {
    const publicSocket = getPublicSocket();
    const handleNewListing = (payload) => {
      if (!payload) return;
      if (payload.userId && payload.userId === user?.$id) return;
      if (payload.isAvailable === false) return;
      if (effectiveFilters.minRent && Number(payload.rent) < Number(effectiveFilters.minRent)) return;
      if (effectiveFilters.maxRent && Number(payload.rent) > Number(effectiveFilters.maxRent)) return;
      if (
        effectiveFilters.location &&
        !String(payload.location || "")
          .toLowerCase()
          .includes(String(effectiveFilters.location).trim().toLowerCase())
      ) {
        return;
      }
      if (effectiveFilters.preferences && payload.preferences !== effectiveFilters.preferences) return;
      if (effectiveFilters.amenities?.length) {
        const listAmens = Array.isArray(payload.amenities)
          ? payload.amenities
          : String(payload.amenities || "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);
        if (!effectiveFilters.amenities.every((a) => listAmens.includes(a))) return;
      }
      setNewListingsCount((c) => c + 1);
    };
    publicSocket.on("listing:created", handleNewListing);
    return () => {
      publicSocket.off("listing:created", handleNewListing);
    };
  }, [user?.$id, effectiveFilters]);

  const handleShowNewListings = async () => {
    setNewListingsCount(0);
    await queryClient.invalidateQueries({ queryKey: ["listings"] });
    await refetch();
    listingsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const isNearbyActive = filters.lat !== undefined && filters.lng !== undefined;
  const radiusKm = filters.radiusKm || 5;

  const clearNearMe = () => {
    setFilters((prev) => {
      const next = { ...prev };
      delete next.lat;
      delete next.lng;
      delete next.radiusKm;
      return next;
    });
  };

  const handleToggleNearMe = () => {
    if (isNearbyActive) {
      clearNearMe();
      return;
    }

    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }

    setLocatingNearby(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setFilters((prev) => ({
          ...prev,
          lat: coords.latitude,
          lng: coords.longitude,
          radiusKm: 5,
        }));
        setLocatingNearby(false);
        toast.success("Showing rooms within 5 km of you!");
      },
      (err) => {
        setLocatingNearby(false);
        if (err.code === err.PERMISSION_DENIED) {
          toast.error("Location permission denied. Please allow location access.");
        } else {
          toast.error("Unable to get your current location");
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleChangeRadius = (nextRadius) => {
    setFilters((prev) => ({
      ...prev,
      radiusKm: nextRadius,
    }));
  };

  const handleApplyFilters = (nextFilters) => {
    if (urlLocation && nextFilters.location !== urlLocation) {
      setSearchParams({}, { replace: true });
    }
    setFilters((prev) => {
      const merged = { ...nextFilters };
      if (prev.lat !== undefined && prev.lng !== undefined) {
        merged.lat = prev.lat;
        merged.lng = prev.lng;
        merged.radiusKm = prev.radiusKm || 5;
      }
      return merged;
    });
  };

  const handleSaveSearch = async (f) => {
    if (!user) {
      toast.error("Sign in to save search alerts");
      return;
    }
    const parts = [
      f.location || "Any area",
      f.maxRent ? `≤ ₹${Number(f.maxRent).toLocaleString()}` : null,
      f.furnishing || null,
    ].filter(Boolean);
    try {
      await createSavedSearch(parts.join(" · "), f);
      toast.success("Search alert saved! We'll notify you on matching rooms.");
    } catch (err) {
      toast.error(err?.message || "Could not save search alert");
    }
  };

  return (
    <div className="wrap pt-4 pb-10 sm:pt-10 sm:pb-16">
      {newListingsCount > 0 && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-40 transition-all ${
            showStickyBar ? "top-[108px] sm:top-[118px]" : "top-16 sm:top-20"
          }`}
        >
          <button
            type="button"
            onClick={handleShowNewListings}
            className="modal-pop btn btn-p text-xs sm:text-sm px-4 py-2 rounded-full shadow-lg whitespace-nowrap"
          >
            ✨ {newListingsCount} new {newListingsCount === 1 ? "room" : "rooms"} posted — Tap to show
          </button>
        </div>
      )}

      {/* Floating Quick-Bar when scrolled down */}
      {showStickyBar && (
        <div
          className="modal-pop fixed top-[60px] sm:top-[68px] left-1/2 -translate-x-1/2 z-30 glass rounded-full px-2 sm:px-3 py-1 sm:py-1.5 flex items-center gap-1 sm:gap-2 border shadow-lg max-w-[94vw] overflow-x-auto no-scrollbar"
          style={{ borderColor: "var(--bdr)", boxShadow: "var(--sh2)" }}
        >
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="border-0 bg-transparent text-xs font-semibold px-2.5 py-1 rounded-full cursor-pointer whitespace-nowrap"
            style={{ color: "var(--tx)" }}
          >
            🔍 Filters
          </button>
          {user && (
            <button
              type="button"
              onClick={handleToggleNearMe}
              className="border-0 text-xs font-semibold px-2.5 py-1 rounded-full cursor-pointer whitespace-nowrap"
              style={{
                background: isNearbyActive ? "var(--p-l)" : "transparent",
                color: isNearbyActive ? "var(--p)" : "var(--tx2)",
              }}
            >
              📍 {isNearbyActive ? `Near Me (${radiusKm}km)` : "Near Me"}
            </button>
          )}
          <div className="h-4 w-px shrink-0" style={{ background: "var(--bdr)" }} />
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === "grid" ? "map" : "grid"))}
            className="border-0 text-xs font-semibold px-2.5 py-1 rounded-full cursor-pointer whitespace-nowrap"
            style={{ background: "var(--p)", color: "#fff" }}
          >
            {viewMode === "grid" ? "🗺️ Map View" : "⊞ Grid View"}
          </button>
        </div>
      )}
      <div ref={listingsTopRef} />
      {/* Hero */}
      <div className="fade-up hero-glow text-center mb-6 sm:mb-12 mt-1 sm:mt-4">
        <div className="hero-orb-1" />
        <div className="hero-orb-2" />
        <span
          className="badge"
          style={{
            marginBottom: 10,
            padding: "5px 14px",
            fontSize: "0.75rem",
            boxShadow: "0 4px 12px var(--p-glow)",
          }}
        >
          Find your room, right in your hands
        </span>
        <h1
          style={{
            fontSize: "clamp(1.75rem, 6vw, 4rem)",
            fontWeight: 800,
            letterSpacing: "-0.04em",
            margin: "10px 0 10px",
            lineHeight: 1.12,
          }}
        >
          Your next home, <br />
          <span className="grad-text">waiting for you.</span>
        </h1>
        <p
          className="text-sm sm:text-[1.0625rem]"
          style={{
            color: "var(--tx2)",
            maxWidth: 520,
            margin: "0 auto",
            lineHeight: 1.55,
          }}
        >
          Discover verified roommates, browse listings, and message owners — all in one place.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-xs font-medium" style={{ color: "var(--tx2)" }}>
          <span className="px-3 py-1 rounded-full border" style={{ background: "var(--sur)", borderColor: "var(--bdr)" }}>
            ✓ Verified Profiles
          </span>
          <span className="px-3 py-1 rounded-full border" style={{ background: "var(--sur)", borderColor: "var(--bdr)" }}>
            💬 Instant Chat
          </span>
          <span className="px-3 py-1 rounded-full border" style={{ background: "var(--sur)", borderColor: "var(--bdr)" }}>
            💸 Smart Bill Split
          </span>
        </div>
      </div>

      {/* Search & Nearby Filters */}
      {flatGlance && (
        <div
          className="card p-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{ borderColor: "var(--bdr)" }}
        >
          <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
            <span className="badge font-bold">🏠 {flatGlance.roomName}</span>
            <span
              className="font-bold tabular-nums"
              style={{
                color:
                  flatGlance.myBalance > 0
                    ? "#10b981"
                    : flatGlance.myBalance < 0
                      ? "var(--p)"
                      : "var(--tx2)",
              }}
            >
              {flatGlance.myBalance > 0
                ? `Owed +₹${flatGlance.myBalance.toFixed(0)}`
                : flatGlance.myBalance < 0
                  ? `You owe ₹${Math.abs(flatGlance.myBalance).toFixed(0)}`
                  : "All settled ✓"}
            </span>
            <span style={{ color: "var(--tx2)" }}>
              · 🧹 {flatGlance.pendingChores} chore{flatGlance.pendingChores === 1 ? "" : "s"} pending
            </span>
            <span style={{ color: "var(--tx2)" }}>
              · 🛒 {flatGlance.pendingShopping} to buy
            </span>
          </div>
          <Link to="/expenses" className="btn btn-o text-xs py-1.5 px-3 no-underline shrink-0 justify-center">
            Open Flat Hub →
          </Link>
        </div>
      )}

      <Filters
        onApply={handleApplyFilters}
        showNearMe={!!user}
        isNearbyActive={isNearbyActive}
        locatingNearby={locatingNearby}
        radiusKm={radiusKm}
        onToggleNearMe={handleToggleNearMe}
        onChangeRadius={handleChangeRadius}
        onSaveSearch={handleSaveSearch}
      />

      {/* Error */}
      {isError && (
        <div
          style={{
            textAlign: "center",
            padding: "48px 24px",
            background: "var(--sur)",
            borderRadius: 16,
            border: "1px solid var(--bdr)",
          }}
        >
          <div style={{ fontSize: 40, marginBottom: 12 }}>⚠️</div>
          <p style={{ color: "var(--p)", fontWeight: 600, marginBottom: 6 }}>
            Failed to load listings
          </p>
          <p style={{ color: "var(--tx2)", fontSize: "0.875rem" }}>
            {error.message}
          </p>
        </div>
      )}

      {/* Skeleton grid */}
      {isLoading && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(290px, 100%), 1fr))", gap: 24 }}>
          {[...Array(6)].map((_, i) => (
            <ListingSkeleton key={i} />
          ))}
        </div>
      )}

      {/* Listings grid */}
      {!isLoading &&
        !isError &&
        (() => {
          const listings = data?.pages.flatMap((p) => p.documents) ?? [];
          const totalCount = data?.pages?.[0]?.pagination?.total ?? listings.length;

          return (
            <>
              {listings.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5 px-1">
                  <div className="text-sm" style={{ color: "var(--tx2)" }}>
                    {isNearbyActive ? (
                      <span>
                        📍 Showing <strong style={{ color: "var(--tx)" }}>{totalCount}</strong>{" "}
                        room{totalCount !== 1 ? "s" : ""} within{" "}
                        <strong style={{ color: "var(--p)" }}>{radiusKm} km</strong> • nearest first
                      </span>
                    ) : (
                      <span>
                        Showing <strong style={{ color: "var(--tx)" }}>{listings.length}</strong> of{" "}
                        <strong style={{ color: "var(--tx)" }}>{totalCount}</strong> available room{totalCount !== 1 ? "s" : ""}
                      </span>
                    )}
                  </div>

                  <div
                    className="inline-flex items-center p-1 rounded-xl border"
                    style={{ background: "var(--sur2)", borderColor: "var(--bdr)" }}
                  >
                    <button
                      type="button"
                      onClick={() => setViewMode("grid")}
                      className="border-0 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all"
                      style={{
                        background: viewMode === "grid" ? "var(--sur)" : "transparent",
                        color: viewMode === "grid" ? "var(--p)" : "var(--tx2)",
                        boxShadow: viewMode === "grid" ? "var(--sh1)" : "none",
                      }}
                    >
                      ⊞ Grid
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("map")}
                      className="border-0 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all"
                      style={{
                        background: viewMode === "map" ? "var(--sur)" : "transparent",
                        color: viewMode === "map" ? "var(--p)" : "var(--tx2)",
                        boxShadow: viewMode === "map" ? "var(--sh1)" : "none",
                      }}
                    >
                      🗺️ Map
                    </button>
                  </div>
                </div>
              )}

              {listings.length === 0 ? (
                <div
                  className="card p-10 sm:p-14 text-center"
                  style={{ maxWidth: 520, margin: "24px auto" }}
                >
                  <div style={{ fontSize: 52, marginBottom: 14 }}>
                    {isNearbyActive ? "📍" : "🏘️"}
                  </div>
                  <h2 style={{ fontSize: "1.25rem", marginBottom: 8 }}>
                    {isNearbyActive
                      ? `No rooms found within ${radiusKm} km`
                      : "No listings found"}
                  </h2>
                  <p style={{ color: "var(--tx2)", fontSize: "0.875rem", marginBottom: 20 }}>
                    {isNearbyActive
                      ? "Try expanding your search radius or browse all available rooms."
                      : "Try adjusting your filters or be the first to post a listing."}
                  </p>
                  {isNearbyActive && (
                    <div className="flex flex-wrap justify-center gap-2.5">
                      {radiusKm < 10 && (
                        <button
                          type="button"
                          onClick={() => handleChangeRadius(10)}
                          className="btn btn-p text-sm"
                        >
                          Expand to 10 km
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={clearNearMe}
                        className="btn btn-o text-sm"
                      >
                        Show all rooms
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {viewMode === "map" ? (
                    <ListingsMapView listings={listings} />
                  ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(290px, 100%), 1fr))", gap: 24 }}>
                      {listings.map((l, idx) => (
                        <ListingCard key={l.$id} listing={l} index={idx} />
                      ))}
                    </div>
                  )}

                  {hasNextPage && (
                    <div style={{ textAlign: "center", marginTop: 48 }}>
                      <button
                        onClick={() => fetchNextPage()}
                        disabled={isFetchingNextPage}
                        className="btn btn-o"
                        style={{ padding: "12px 32px", fontSize: "0.9375rem" }}
                      >
                        {isFetchingNextPage ? "Loading..." : "Load More Listings"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          );
        })()}

      {/* Recently Viewed Strip */}
      {recentlyViewed.length > 0 && (
        <section className="mt-12 pt-8 border-t" style={{ borderColor: "var(--bdr)" }}>
          <h2 className="section-title text-lg sm:text-xl m-0 mb-1">Recently Viewed</h2>
          <p className="text-xs sm:text-sm m-0 mb-4" style={{ color: "var(--tx2)" }}>
            Pick up right where you left off
          </p>
          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
            {recentlyViewed.map((item) => (
              <Link
                key={item.$id}
                to={`/listing/${item.$id}`}
                className="card p-2.5 flex items-center gap-3 shrink-0 w-[240px] snap-start no-underline"
              >
                <img
                  src={item.image || "https://placehold.co/120x120/FFF1F2/E11D48?text=Room"}
                  alt={item.title}
                  className="w-14 h-14 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate" style={{ color: "var(--tx)" }}>
                    {item.title}
                  </div>
                  <div className="text-[11px] truncate" style={{ color: "var(--tx2)" }}>
                    {item.location}
                  </div>
                  <div className="text-xs font-extrabold tabular-nums mt-0.5" style={{ color: "var(--p)" }}>
                    ₹{Number(item.rent || 0).toLocaleString()}/mo
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Featured Neighborhoods + How It Works */}
      <section ref={revealSectionRef} className="scroll-reveal mt-14 pt-10 border-t" style={{ borderColor: "var(--bdr)" }}>
        <div className="mb-8">
          <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
            <div>
              <h2 className="section-title text-lg sm:text-xl m-0">Popular Neighborhoods</h2>
              <p className="text-xs sm:text-sm m-0 mt-1" style={{ color: "var(--tx2)" }}>
                Jump straight into high-demand roommate hubs
              </p>
            </div>
            {urlLocation && (
              <button
                type="button"
                onClick={() => setSearchParams({}, { replace: true })}
                className="btn btn-ghost text-xs py-1 px-2.5"
              >
                Clear area filter ✕
              </button>
            )}
          </div>
          <div className="flex md:grid md:grid-cols-6 gap-3 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar pb-1">
            {FEATURED_AREAS.map((area) => {
              const active = urlLocation.toLowerCase() === area.name.toLowerCase();
              return (
                <button
                  key={area.name}
                  type="button"
                  onClick={() => {
                    setSearchParams({ location: area.name }, { replace: true });
                    listingsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  className="card p-3.5 text-left cursor-pointer border shrink-0 w-[148px] md:w-auto snap-start"
                  style={{
                    borderColor: active ? "var(--p)" : "var(--bdr)",
                    background: active ? "var(--p-l)" : "var(--sur)",
                  }}
                >
                  <div className="text-xl mb-1.5">{area.icon}</div>
                  <div className="font-semibold text-sm" style={{ color: "var(--tx)" }}>{area.name}</div>
                  <div className="text-[11px]" style={{ color: "var(--tx2)" }}>{area.city}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-10">
          <h2 className="section-title text-lg sm:text-xl m-0 mb-1">How Roomie Finder Works</h2>
          <p className="text-xs sm:text-sm m-0 mb-5" style={{ color: "var(--tx2)" }}>
            From finding a verified flat to splitting monthly bills effortlessly
          </p>
          <div className="flex md:grid md:grid-cols-3 gap-4 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar pb-1">
            {[
              {
                step: "01",
                icon: "🔍",
                title: "Browse & Filter Smartly",
                desc: "Search by budget, amenities, GPS Near Me radius, or interactive price pins on the map.",
              },
              {
                step: "02",
                icon: "✨",
                title: "AI Fit & Verified Chat",
                desc: "Spot overpriced deals or hidden costs with AI insights, then message hosts live in one click.",
              },
              {
                step: "03",
                icon: "💸",
                title: "Split Rent & Chores",
                desc: "Create a shared expense room, track recurring bills, assign chores, and settle via UPI.",
              },
            ].map((item) => (
              <div key={item.step} className="card p-5 shrink-0 w-[270px] md:w-auto snap-start">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-2xl">{item.icon}</span>
                  <span className="badge text-[11px] font-bold">Step {item.step}</span>
                </div>
                <h3 className="text-base font-bold m-0 mb-1.5">{item.title}</h3>
                <p className="text-xs sm:text-sm m-0 leading-relaxed" style={{ color: "var(--tx2)" }}>
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
