import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const DEFAULT_CENTER = [20.5937, 78.9629];

function formatShortRent(rent) {
  const n = Number(rent || 0);
  if (n >= 1000) return `₹${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return `₹${n}`;
}

export default function ListingsMapView({ listings = [] }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);

  useEffect(() => {
    navigateRef.current = navigate;
  });

  const geoListings = listings.filter(
    (l) => typeof l.latitude === "number" && typeof l.longitude === "number"
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 5,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (geoListings.length === 0) return;

    const bounds = [];
    geoListings.forEach((l) => {
      const icon = L.divIcon({
        className: "",
        html: `<div style="background:var(--p,#E11D48);color:#fff;font-weight:700;font-size:12px;padding:4px 9px;border-radius:999px;border:2px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.28);white-space:nowrap;transform:translate(-50%,-50%);cursor:pointer;">${formatShortRent(l.rent)}</div>`,
        iconSize: [52, 26],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([l.latitude, l.longitude], { icon }).addTo(layer);
      const popupEl = document.createElement("div");
      popupEl.style.minWidth = "180px";
      popupEl.innerHTML = `
        <div style="font-weight:700;font-size:13px;margin-bottom:3px;">${String(l.title || "").replace(/</g, "&lt;")}</div>
        <div style="font-size:11px;opacity:0.75;margin-bottom:6px;">📍 ${String(l.location || "").replace(/</g, "&lt;")}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <strong style="color:#E11D48;font-size:13px;">₹${Number(l.rent || 0).toLocaleString()}/mo</strong>
          <button type="button" style="background:#E11D48;color:#fff;border:none;border-radius:8px;padding:4px 10px;font-size:11px;font-weight:600;cursor:pointer;">View →</button>
        </div>
      `;
      popupEl.querySelector("button")?.addEventListener("click", () => {
        navigateRef.current(`/listing/${l.$id}`);
      });
      marker.bindPopup(popupEl);
      bounds.push([l.latitude, l.longitude]);
    });

    if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    }
  }, [geoListings]);

  return (
    <div className="card overflow-hidden" style={{ borderRadius: 20 }}>
      <div className="relative isolate w-full h-[420px] sm:h-[500px]" style={{ background: "var(--sur2)" }}>
        <div ref={containerRef} className="w-full h-full z-10" />
        {geoListings.length === 0 && (
          <div
            className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center"
            style={{ background: "rgba(0,0,0,0.45)", backdropFilter: "blur(3px)", color: "#fff" }}
          >
            <div className="text-3xl mb-2">🗺️</div>
            <p className="font-semibold text-sm m-0 mb-1">No pinned coordinates on these listings yet</p>
            <p className="text-xs opacity-85 m-0 max-w-xs">
              Listings created with the map pin picker will appear here as interactive price markers.
            </p>
          </div>
        )}
      </div>
      <div
        className="px-4 py-2.5 text-xs flex items-center justify-between border-t"
        style={{ borderColor: "var(--bdr)", color: "var(--tx2)" }}
      >
        <span>Showing {geoListings.length} of {listings.length} rooms with map coordinates</span>
        <span>Click any price pin to preview</span>
      </div>
    </div>
  );
}
