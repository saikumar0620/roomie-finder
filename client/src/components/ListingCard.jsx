import { getFilePreview } from "../services/listing.service";
import FavoriteButton from "./FavoriteButton";
import ImageCarousel from "./ImageCarousel";
import { Link } from "react-router-dom";
import { useScrollReveal } from "../hooks/useScrollReveal";

export default function ListingCard({ listing, index = 0 }) {
  const revealRef = useScrollReveal(0.06);
  const imageUrls = listing.images?.length
    ? listing.images.map((img) => getFilePreview(img).toString())
    : ["https://placehold.co/600x400/FFF1F2/E11D48?text=No+Image"];

  return (
    <Link to={`/listing/${listing.$id}`} className="h-full" style={{ textDecoration: "none", display: "block" }}>
      <div
        ref={revealRef}
        className="card scroll-reveal h-full flex flex-col"
        style={{ cursor: "pointer", transitionDelay: `${(index % 6) * 55}ms` }}
      >
        {/* Image Carousel */}
        <div className="skel" style={{ position: "relative", overflow: "hidden", height: 200, borderRadius: 0 }}>
          <ImageCarousel
            images={imageUrls}
            alt={listing.title}
            height="h-[200px]"
            rounded="rounded-none"
            preventLinkNavigation
          />
          {/* Gradient overlay */}
          <div style={{
            position: "absolute", bottom: 0, left: 0, right: 0, height: 80,
            background: "linear-gradient(to top, rgba(0,0,0,0.35), transparent)",
          }} />

          {/* Rented Overlay */}
          {listing.isAvailable === false && (
            <div style={{
              position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
              background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center",
              backdropFilter: "blur(2px)"
            }}>
              <span style={{
                background: "var(--p)", color: "#fff", padding: "8px 16px", borderRadius: 8,
                fontSize: "1.125rem", fontWeight: 700, letterSpacing: "1px", textTransform: "uppercase"
              }}>
                Rented
              </span>
            </div>
          )}
          {/* Rent badge */}
          <div className="tabular-nums" style={{
            position: "absolute", bottom: 12, left: 14,
            background: "rgba(255,255,255,0.92)",
            backdropFilter: "blur(12px)",
            padding: "3px 10px",
            borderRadius: 100,
            fontSize: "0.8rem",
            fontWeight: 600,
            color: "var(--p)",
            boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
          }}>
            ₹{listing.rent?.toLocaleString()}/mo
          </div>
          {/* Distance Pill (when Near Me is active) */}
          {listing.distanceKm !== null && listing.distanceKm !== undefined && (
            <div
              style={{
                position: "absolute",
                top: 10,
                left: 10,
                background: "rgba(0,0,0,0.62)",
                backdropFilter: "blur(8px)",
                color: "#fff",
                fontWeight: 600,
                fontSize: "0.75rem",
                padding: "4px 10px",
                borderRadius: 100,
                boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
              }}
            >
              📍 {listing.distanceKm} km away
            </div>
          )}
          {/* Favorite */}
          <div style={{ position: "absolute", top: 10, right: 10 }}>
            <FavoriteButton listingId={listing.$id} />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 flex flex-col" style={{ padding: "16px 20px 20px" }}>
          <div className="flex items-center justify-between gap-2">
            <h3 style={{
              margin: 0, fontSize: "1rem", fontWeight: 600,
              color: "var(--tx)", letterSpacing: "-0.01em",
              whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
            }}>
              {listing.title}
            </h3>
            {listing.ownerVerified && (
              <span
                className="shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full"
                style={{
                  background: "rgba(16,185,129,0.14)",
                  color: "#059669",
                }}
              >
                ✓ Verified
              </span>
            )}
          </div>
          <p className="truncate" style={{ margin: "4px 0 12px", fontSize: "0.8125rem", color: "var(--tx2)" }}>
            📍 {listing.location}
          </p>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {listing.preferences && (
              <span className="tag text-[11px] py-0.5 px-2.5">
                {listing.preferences}
              </span>
            )}
            {listing.furnishing && (
              <span className="tag text-[11px] py-0.5 px-2.5">
                🛋️ {listing.furnishing}
              </span>
            )}
            {listing.deposit !== null && listing.deposit !== undefined && (
              <span className="tag text-[11px] py-0.5 px-2.5 tabular-nums">
                Deposit ₹{Number(listing.deposit).toLocaleString()}
              </span>
            )}
          </div>
          <div className="mt-auto" style={{
            padding: "8px 14px",
            background: "var(--p-l)",
            borderRadius: 10,
            fontSize: "0.8rem",
            fontWeight: 500,
            color: "var(--p)",
            textAlign: "center",
            transition: "background 0.2s ease",
          }}>
            View Details →
          </div>
        </div>
      </div>
    </Link>
  );
}