import { useState, useEffect, useRef } from "react";
import toast from "react-hot-toast";
import LocationAutocomplete from "./LocationAutocomplete";
import { aiSearchListings } from "../services/listing.service";

const AMENITIES_LIST = [
  { id: "WiFi", icon: "📶" },
  { id: "AC", icon: "❄️" },
  { id: "Gym", icon: "🏋️" },
  { id: "Parking", icon: "🚗" },
  { id: "Attached Washroom", icon: "🚿" },
  { id: "Washing Machine", icon: "🧺" },
  { id: "Power Backup", icon: "⚡" },
  { id: "Geyser", icon: "♨️" },
  { id: "Balcony", icon: "🪴" },
];

const RADIUS_OPTIONS = [2, 5, 10];

const PRICE_RANGES = [
  { label: "All Prices", min: "", max: "" },
  { label: "Under ₹8k", min: "", max: "8000" },
  { label: "₹8k – ₹15k", min: "8000", max: "15000" },
  { label: "₹15k – ₹25k", min: "15000", max: "25000" },
  { label: "₹25k+", min: "25000", max: "" },
];

export default function Filters({
  onApply,
  showNearMe = false,
  isNearbyActive = false,
  locatingNearby = false,
  radiusKm = 5,
  onToggleNearMe,
  onChangeRadius,
  onSaveSearch,
}) {
  const [minRent, setMinRent] = useState("");
  const [maxRent, setMaxRent] = useState("");
  const [location, setLocation] = useState("");
  const [preferences, setPreferences] = useState("");
  const [furnishing, setFurnishing] = useState("");
  const [amenities, setAmenities] = useState([]);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [aiQuery, setAiQuery] = useState("");
  const [aiSearching, setAiSearching] = useState(false);
  const [aiExplanation, setAiExplanation] = useState("");
  const locationWrapRef = useRef(null);

  const handleAiSearch = async () => {
    const trimmed = aiQuery.trim();
    if (trimmed.length < 2) {
      toast.error("Describe what you're looking for (e.g. Furnished room under 12k in Madhapur)");
      return;
    }
    setAiSearching(true);
    try {
      const res = await aiSearchListings(trimmed);
      const f = res?.filters || {};
      setMinRent(f.minRent || "");
      setMaxRent(f.maxRent || "");
      setLocation(f.location || "");
      setFurnishing(f.furnishing || "");
      setPreferences(f.preferences || "");
      setAmenities(Array.isArray(f.amenities) ? f.amenities : []);
      setAiExplanation(res?.explanation || "AI filters applied");
      onApply({
        minRent: f.minRent || "",
        maxRent: f.maxRent || "",
        location: f.location || "",
        furnishing: f.furnishing || "",
        preferences: f.preferences || "",
        amenities: Array.isArray(f.amenities) ? f.amenities : [],
        verifiedOnly: verifiedOnly ? "true" : undefined,
      });
    } catch (err) {
      toast.error(err?.message || "Could not run AI search right now");
    } finally {
      setAiSearching(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "/") return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      locationWrapRef.current?.querySelector("input")?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeAdvancedCount =
    (minRent ? 1 : 0) +
    (maxRent ? 1 : 0) +
    (preferences ? 1 : 0) +
    (furnishing ? 1 : 0) +
    (verifiedOnly ? 1 : 0) +
    amenities.length;

  const toggleAmenity = (amenity) => {
    setAmenities((prev) =>
      prev.includes(amenity)
        ? prev.filter((a) => a !== amenity)
        : [...prev, amenity]
    );
  };

  const handleSelectPriceRange = (range) => {
    setMinRent(range.min);
    setMaxRent(range.max);
    onApply({
      minRent: range.min,
      maxRent: range.max,
      location,
      preferences,
      furnishing,
      amenities,
      verifiedOnly: verifiedOnly ? "true" : undefined,
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (minRent !== "" && maxRent !== "" && Number(minRent) > Number(maxRent)) {
      toast.error("Min rent cannot be greater than max rent");
      return;
    }
    onApply({
      minRent,
      maxRent,
      location,
      preferences,
      furnishing,
      amenities,
      verifiedOnly: verifiedOnly ? "true" : undefined,
    });
  };

  const handleReset = () => {
    setMinRent("");
    setMaxRent("");
    setLocation("");
    setPreferences("");
    setFurnishing("");
    setAmenities([]);
    setVerifiedOnly(false);
    onApply({});
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-4 sm:p-6 mb-8"
      style={{
        background: "var(--sur)",
        border: "1px solid var(--bdr)",
        borderRadius: 20,
        boxShadow: "var(--sh2)",
      }}
    >
      {/* Ask AI Natural-Language Search */}
      <div className="mb-4 pb-4 border-b" style={{ borderColor: "var(--bdr)" }}>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            className="inp flex-1 text-sm"
            placeholder='✨ Ask AI: "Furnished room under 12k near Madhapur with WiFi"'
            value={aiQuery}
            onChange={(e) => setAiQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAiSearch();
              }
            }}
          />
          <button
            type="button"
            onClick={handleAiSearch}
            disabled={aiSearching}
            className="btn btn-p text-xs sm:text-sm py-2.5 px-4 shrink-0 whitespace-nowrap"
          >
            {aiSearching ? "Thinking..." : "✨ AI Search"}
          </button>
        </div>
        {aiExplanation && (
          <div
            className="mt-2 flex items-center justify-between gap-2 text-xs px-3 py-1.5 rounded-lg border"
            style={{ background: "var(--p-l)", color: "var(--p)", borderColor: "rgba(225,29,72,0.2)" }}
          >
            <span>✨ {aiExplanation}</span>
            <button
              type="button"
              onClick={() => setAiExplanation("")}
              className="bg-transparent border-none cursor-pointer font-bold"
              style={{ color: "var(--p)" }}
              aria-label="Dismiss AI search summary"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Nearby Quick-Discovery Strip (logged-in users) */}
      {showNearMe && (
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b"
          style={{ borderColor: "var(--bdr)" }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{
                background: isNearbyActive ? "#10b981" : "var(--p)",
                boxShadow: isNearbyActive
                  ? "0 0 0 4px rgba(16,185,129,0.18)"
                  : "0 0 0 4px var(--p-glow)",
              }}
            />
            <div>
              <div className="text-sm font-semibold" style={{ color: "var(--tx)" }}>
                {isNearbyActive
                  ? `Nearby mode active (${radiusKm} km radius)`
                  : "Find rooms around your current location"}
              </div>
              <div className="text-xs" style={{ color: "var(--tx2)" }}>
                {isNearbyActive
                  ? "Sorted closest to you first"
                  : "Instantly filter available rooms within 5 km using GPS"}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isNearbyActive ? (
              <>
                <div
                  className="inline-flex items-center p-1 rounded-xl border"
                  style={{
                    background: "var(--sur2)",
                    borderColor: "var(--bdr)",
                  }}
                >
                  {RADIUS_OPTIONS.map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => onChangeRadius?.(km)}
                      className="border-0 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer transition-all"
                      style={{
                        background:
                          radiusKm === km ? "var(--p)" : "transparent",
                        color: radiusKm === km ? "#fff" : "var(--tx2)",
                      }}
                    >
                      {km} km
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onToggleNearMe}
                  className="btn btn-o text-xs py-1.5 px-3"
                >
                  Clear ✕
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onToggleNearMe}
                disabled={locatingNearby}
                className="btn btn-p text-xs sm:text-sm py-2 px-4 w-full sm:w-auto justify-center"
              >
                {locatingNearby ? "📍 Detecting GPS..." : "📍 Rooms Near Me (5 km)"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Quick Price Range Pills (always visible on mobile & desktop) */}
      <div className="flex items-center gap-2 mb-4 overflow-x-auto no-scrollbar pb-0.5">
        <span className="text-xs font-semibold shrink-0" style={{ color: "var(--tx2)" }}>
          💰 Budget:
        </span>
        {PRICE_RANGES.map((range) => {
          const isSelected = minRent === range.min && maxRent === range.max;
          return (
            <button
              key={range.label}
              type="button"
              onClick={() => handleSelectPriceRange(range)}
              className="shrink-0 whitespace-nowrap text-xs font-semibold px-3 py-1.5 rounded-full cursor-pointer border transition-all"
              style={{
                background: isSelected ? "var(--p)" : "var(--sur2)",
                color: isSelected ? "#fff" : "var(--tx2)",
                borderColor: isSelected ? "var(--p)" : "var(--bdr)",
              }}
            >
              {range.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div ref={locationWrapRef} className="sm:col-span-2 lg:col-span-3 order-1 lg:order-2">
          <div className="flex items-center justify-between mb-1.5">
            <label className="lbl m-0">Location</label>
            <kbd
              className="hidden lg:inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded border"
              style={{ background: "var(--sur2)", borderColor: "var(--bdr)", color: "var(--tx3)" }}
              title="Press / to search"
            >
              /
            </kbd>
          </div>
          <LocationAutocomplete
            value={location}
            onChange={setLocation}
            placeholder="City or area..."
          />
        </div>

        <div className={`${mobileExpanded ? "grid" : "hidden sm:grid"} grid-cols-2 gap-2 sm:col-span-2 lg:col-span-3 order-3 lg:order-1`}>
          <div>
            <label className="lbl">Min Rent (₹)</label>
            <input
              type="number"
              min={0}
              placeholder="0"
              className="inp"
              value={minRent}
              onChange={(e) => setMinRent(e.target.value)}
            />
          </div>
          <div>
            <label className="lbl">Max Rent (₹)</label>
            <input
              type="number"
              min={0}
              placeholder="Any"
              className="inp"
              value={maxRent}
              onChange={(e) => setMaxRent(e.target.value)}
            />
          </div>
        </div>

        <div className={`${mobileExpanded ? "grid" : "hidden sm:grid"} grid-cols-2 gap-2 sm:col-span-2 lg:col-span-3 order-4 lg:order-3`}>
          <div>
            <label className="lbl">Furnishing</label>
            <select
              className="inp"
              value={furnishing}
              onChange={(e) => setFurnishing(e.target.value)}
              style={{ appearance: "none", cursor: "pointer" }}
            >
              <option value="">Any</option>
              <option value="Fully Furnished">Fully Furnished</option>
              <option value="Semi Furnished">Semi Furnished</option>
              <option value="Unfurnished">Unfurnished</option>
            </select>
          </div>
          <div>
            <label className="lbl">Preference</label>
            <select
              className="inp"
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              style={{ appearance: "none", cursor: "pointer" }}
            >
              <option value="">Any</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="couple">Couple</option>
              <option value="student">Student</option>
              <option value="professional">Professional</option>
              <option value="any">No preference</option>
            </select>
          </div>
        </div>

        <div className="sm:col-span-2 lg:col-span-3 flex items-center gap-2 order-2 lg:order-4">
          <button
            type="submit"
            className="btn btn-p flex-1 h-[46px] px-4 whitespace-nowrap justify-center"
          >
            Search
          </button>
          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            className="btn btn-o sm:hidden h-[46px] px-3.5 whitespace-nowrap justify-center"
            style={{
              borderColor: activeAdvancedCount > 0 ? "var(--p)" : "var(--bdr)",
              color: activeAdvancedCount > 0 ? "var(--p)" : "var(--tx)",
            }}
          >
            ⚙️ {activeAdvancedCount > 0 ? `(${activeAdvancedCount})` : "Filters"}
          </button>
          <button
            type="button"
            className={`btn btn-o h-[46px] px-4 whitespace-nowrap justify-center ${
              mobileExpanded ? "inline-flex" : "hidden sm:inline-flex"
            }`}
            onClick={handleReset}
          >
            Reset
          </button>
        </div>
      </div>

      <div className={`mt-4 ${mobileExpanded ? "block" : "hidden sm:block"}`}>
        <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
          <label className="lbl mb-0">Amenities &amp; Trust</label>
          <div className="flex items-center gap-2">
            {onSaveSearch && (
              <button
                type="button"
                onClick={() =>
                  onSaveSearch({
                    minRent,
                    maxRent,
                    location,
                    preferences,
                    furnishing,
                    amenities,
                  })
                }
                className="text-xs font-semibold px-3 py-1 rounded-full cursor-pointer transition-all border"
                style={{
                  background: "var(--p-l)",
                  color: "var(--p)",
                  borderColor: "var(--p)",
                }}
              >
                🔔 Save Search Alert
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const next = !verifiedOnly;
                setVerifiedOnly(next);
                onApply({
                  minRent,
                  maxRent,
                  location,
                  preferences,
                  furnishing,
                  amenities,
                  verifiedOnly: next ? "true" : undefined,
                });
              }}
              className="text-xs font-semibold px-3 py-1 rounded-full cursor-pointer transition-all border"
              style={{
                background: verifiedOnly ? "rgba(16,185,129,0.14)" : "var(--sur2)",
                color: verifiedOnly ? "#059669" : "var(--tx2)",
                borderColor: verifiedOnly ? "#10b981" : "var(--bdr)",
              }}
            >
              ✓ Verified Hosts Only
            </button>
          </div>
        </div>
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-2 pb-1">
          {AMENITIES_LIST.map(({ id, icon }) => (
            <label
              key={id}
              className="shrink-0 whitespace-nowrap"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: "0.8125rem",
                cursor: "pointer",
                background: amenities.includes(id)
                  ? "var(--p-light, rgba(225, 29, 72, 0.08))"
                  : "var(--sur2)",
                color: amenities.includes(id) ? "var(--p)" : "var(--tx2)",
                border: `1px solid ${amenities.includes(id) ? "var(--p)" : "var(--bdr)"}`,
                padding: "6px 12px",
                borderRadius: 20,
                transition: "all 0.2s",
              }}
            >
              <input
                type="checkbox"
                style={{ display: "none" }}
                checked={amenities.includes(id)}
                onChange={() => toggleAmenity(id)}
              />
              <span>{icon}</span> {id}
            </label>
          ))}
        </div>
      </div>
    </form>
  );
}
