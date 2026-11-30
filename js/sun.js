// Sunrise and sunset for a place and day (NOAA solar equations, accurate to about a minute).
// Returns UTC milliseconds; { polar: "day" | "night" } when the sun does not rise or set that day.
const rad = Math.PI / 180;
export function sunTimes(lat, lon, when = Date.now()) {
  const d = new Date(when), day0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const jd = day0 / 864e5 + 2440587.5 + 0.5, n = jd - 2451545.0 + 0.0008; // Julian day at noon UTC
  const J = n - lon / 360, M = (357.5291 + 0.98560028 * J) % 360;
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const L = (M + C + 180 + 102.9372) % 360;
  const transit = 2451545.0 + J + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);
  const dec = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad));
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec));
  if (cosH < -1) return { polar: "day" };
  if (cosH > 1) return { polar: "night" };
  const H = Math.acos(cosH) / rad / 360, ms = (j) => Math.round((j - 2440587.5) * 864e5);
  return { rise: ms(transit - H), set: ms(transit + H) };
}
