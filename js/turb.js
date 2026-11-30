// Where turbulence is likely along the route and where the seatbelt signs should go on – an estimate from the flight plan:
// – SIGMETs for turbulence, thunderstorms, mountain waves and cyclones that the route crosses (real warnings, wx branch),
// – clear-air turbulence from SimBrief's winds by level (detailed navlog): vertical wind shear around the planned level,
//   the change of the wind along the route and the jet stream near the tropopause (common rules of thumb for CAT),
// – take-off and landing: climb and descent below FL100.
// No forecast of its own and no performance: only what the OFP and the SIGMETs say, put on the route.
import { S } from "./data.js";
import { t } from "./i18n.js";
import { inRing, greatCircle, distNm } from "./util.js";
import { activeSigmets, hazardOf } from "./sigmet.js";

export const TURB_COL = { 3: "#ff3347", 2: "#ff9f1c", 1: "#ffd200", 0: "#7fa7d9" };
export const TURB_NAME = { 3: "SIGMET on the route", 2: "Turbulence likely", 1: "Turbulence possible", 0: "Climb / descent below FL100" };
const BELT_HAZ = ["TURB", "TS", "TSGR", "MTW", "TC"];

const vec = (w) => { const r = (w.dir * Math.PI) / 180; return [w.spd * Math.sin(r), w.spd * Math.cos(r)]; };
// the wind at an altitude, from the two levels around it
function windAt(winds, alt) {
  const ws = winds.filter((w) => w.dir != null).sort((a, b) => a.alt - b.alt); if (!ws.length) return null;
  const hi = ws.find((w) => w.alt >= alt), lo = [...ws].reverse().find((w) => w.alt <= alt);
  if (!hi || !lo || hi === lo) return hi || lo;
  const k = (alt - lo.alt) / (hi.alt - lo.alt), a = vec(lo), b = vec(hi), x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k;
  return { alt, spd: Math.hypot(x, y), dir: ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360 };
}
// vertical wind shear in kt per 1000 ft around an altitude: the levels just below and above
function vwsAt(winds, alt) {
  const ws = winds.filter((w) => w.dir != null).sort((a, b) => a.alt - b.alt);
  const lo = [...ws].reverse().find((w) => w.alt < alt - 500), hi = ws.find((w) => w.alt > alt + 500);
  if (!lo || !hi) return null;
  const a = vec(lo), b = vec(hi);
  return Math.hypot(b[0] - a[0], b[1] - a[1]) / ((hi.alt - lo.alt) / 1000);
}

// one entry per leg (navlog[i-1] → navlog[i]); SimBrief's wind of a fix is the mean of the leg leading to it
export function turbLegs(o, now = Date.now()) {
  const nl = o?.navlog || []; if (nl.length < 2) return [];
  const sig = activeSigmets(now).filter((s) => BELT_HAZ.includes(s.hazard) || BELT_HAZ.includes((s.hazard || "").slice(0, 2)));
  const out = [];
  for (let i = 1; i < nl.length; i++) {
    const a = nl[i - 1], b = nl[i], alt = b.alt ?? 0, sigs = [];
    let ph = "";
    let lvl = -1;
    // real warnings: a SIGMET over this leg at the planned level
    const pts = a.pos && b.pos ? greatCircle(a.pos, b.pos, 8) : [];
    for (const s of sig) {
      const base = s.base != null && s.base !== "" ? +s.base : null, top = s.top != null && s.top !== "" ? +s.top : null;
      if ((base != null && alt < base - 2000) || (top != null && alt > top + 2000)) continue;
      const ring = s.poly.map(([la, lo]) => [lo, la]);
      if (pts.some((p) => inRing(p, ring))) { lvl = 3; sigs.push(`SIGMET ${t(hazardOf(s)[1])}${s.fir ? " " + s.fir : ""}`); }
    }
    // clear-air turbulence from the winds by level (only above FL100, where the cabin would be walking around)
    let vws = null, hs = null, jet = null;
    if (b.winds?.length && alt >= 10000) {
      vws = vwsAt(b.winds, alt);
      if (vws == null && b.shear != null) vws = b.shear;
      const w1 = windAt(b.winds, alt), w0 = a.winds?.length ? windAt(a.winds, alt) : null, len = a.pos && b.pos ? distNm(a.pos, b.pos) : b.legNm;
      if (w1 && w0 && len) hs = Math.abs(w1.spd - w0.spd) * 150 / Math.max(len, 60); // kt per 150 NM
      if (w1 && w1.spd >= 100 && b.tropo && Math.abs(b.tropo - alt) <= 5000) jet = Math.round(w1.spd);
      let c = -1;
      if ((vws != null && vws >= 5) || (hs != null && hs >= 40) || (jet && vws != null && vws >= 3.5)) c = 2;
      else if ((vws != null && vws >= 3) || (hs != null && hs >= 20) || jet) c = 1;
      if (c < 0) { vws = hs = jet = null; } // only the reasons of a marked leg count
      lvl = Math.max(lvl, c);
    }
    // take-off and landing
    if (lvl < 0 && (i === 1 || i === nl.length - 1 || ((b.stage === "CLB" || b.stage === "DSC") && alt < 10000) || ((a.stage === "CLB" || a.stage === "DSC") && (a.alt ?? 0) < 10000 && alt < 10000))) {
      lvl = 0; ph = t(i <= nl.length / 2 ? "Take-off and climb" : "Descent and landing");
    }
    out.push({ i, lvl, sigs, ph, vws, hs, jet, alt });
  }
  return out;
}
// legs with the same level joined into areas: from fix → to fix, distance and planned times
export function turbAreas(o, now = Date.now()) {
  const nl = o?.navlog || [], legs = turbLegs(o, now), out = [];
  const base = S.st?.takeoff || o?.times?.off || null;
  const mx = (x, y) => (x == null ? y : y == null ? x : Math.max(x, y));
  for (const l of legs) {
    const last = out.at(-1);
    if (last && last.lvl === l.lvl && last.to === l.i - 1) {
      last.to = l.i; last.vws = mx(last.vws, l.vws); last.hs = mx(last.hs, l.hs); last.jet = mx(last.jet, l.jet);
      for (const x of l.sigs) if (!last.sigs.includes(x)) last.sigs.push(x); last.ph ||= l.ph; continue;
    }
    if (l.lvl < 0) continue;
    out.push({ lvl: l.lvl, from: l.i - 1, to: l.i, sigs: [...l.sigs], ph: l.ph, vws: l.vws, hs: l.hs, jet: l.jet });
  }
  for (const a of out) {
    const f = nl[a.from], g = nl[a.to];
    a.fromFix = f.ident; a.toFix = g.ident; a.nmFrom = f.cumNm; a.nm = g.cumNm - f.cumNm;
    a.at = base && f.t != null ? base + f.t * 1000 : null; a.until = base && g.t != null ? base + g.t * 1000 : null;
    a.why = [...a.sigs.slice(0, 2), a.vws >= 3 && t("Wind shear {n} kt/1000 ft", { n: a.vws.toFixed(1) }), a.hs >= 20 && t("Wind changes {n} kt within 150 NM", { n: Math.round(a.hs) }),
      a.jet && t("Jet stream {n} kt near the tropopause", { n: a.jet }), a.ph].filter(Boolean);
  }
  return out;
}
// the next area with the seatbelt signs on in flight (or the one we are in): for To do
export function seatbeltNext(o, d, now = Date.now()) {
  if (!o || !d || !S.st?.takeoff || S.st?.landing) return null;
  const along = d.along ?? 0;
  for (const a of turbAreas(o, now)) {
    if (a.lvl < 1) continue;
    const end = o.navlog[a.to].cumNm, start = a.nmFrom;
    if (end < along) continue;
    const inside = along >= start, gs = S.pilot?.groundspeed || 450, min = inside ? 0 : Math.round(((start - along) / gs) * 60);
    if (!inside && min > 20) return null;
    return { ...a, inside, min };
  }
  return null;
}
