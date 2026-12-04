export async function reverseGeocode(lat, lng) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`
  );
  const data = await res.json();
  const addr = data?.address || {};
  const building =
    addr.house_number && addr.road
      ? `${addr.house_number} ${addr.road}`
      : addr.road || "";
  const area = addr.neighbourhood || addr.suburb || "";
  const city = addr.city || addr.town || addr.village || addr.county || "";
  const state = addr.state || "";
  const parts = [building, area, city, state].filter(Boolean);

  if (parts.length > 0) {
    return Array.from(new Set(parts)).slice(0, 3).join(", ");
  }
  return data?.display_name?.split(",").slice(0, 3).join(", ") || "";
}
