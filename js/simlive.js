// Live data of the simulator (VDGS bridge, js/sim.js) for the loaded flight:
//  * fuel on board: S.liveFob (OFP units) – fuel state, an automatic fuel check about every hour in cruise, landing fuel
//  * the touchdown: rate of descent, G load and bounces measured by the bridge; here the runway, the distance past the
//    threshold and the distance from the centreline (thresholds from OurAirports, vdgs-slot-board branch "atc")
// Without a bridge nothing changes: fuel checks by hand, no landing report.
import { S, derived, emit } from "./data.js";
import { SIM, onSim } from "./sim.js";
import { addCheck, saveFlight } from "./flight.js";
import { notify } from "./notify.js";
import { t, nf } from "./i18n.js";
import { getJSON, distKm, bearing, rad } from "./util.js";
import { runwaysAt, loadRunways } from "./wx.js";
import { fmtW } from "./units.js";

const THR_URL = "https://raw.githubusercontent.com/sbelic95/vdgs-slot-board/atc/thresholds.json";
let THR = null, thrReq = null;
export function loadThresholds() {
  if (!thrReq) thrReq = getJSON(THR_URL, 30000).then((d) => { THR = d || {}; return THR; }).catch(() => { thrReq = null; return {}; });
  return thrReq;
}
const FT_M = 0.3048;
const fresh = () => SIM.ok && SIM.d && Date.now() - SIM.at < 15e3 && (SIM.d.age == null || SIM.d.age < 15);

// fuel on board in the units of the OFP, null without the simulator
export function liveFobOf(o = S.ofp) {
  const kg = fresh() ? SIM.d.fuelKg : null;
  if (!o || kg == null) return null;
  return o.units === "lb" ? kg / 0.45359237 : kg;
}

// ---------- landing ----------
const nrm = (id) => String(id || "").toUpperCase().replace(/^0(\d)/, "$1");
// where on which runway: the end whose course fits the heading at touchdown and whose centreline is nearest
export function placeTouchdown(icao, td, thr = THR, ends = runwaysAt(icao)) {
  const list = thr?.[icao]; if (!list || td?.lat == null || td?.lon == null) return null;
  let best = null;
  for (const [id, v] of Object.entries(list)) {
    const [lat, lon, dispFt] = v;
    const crs = ends.find((e) => nrm(e.id) === nrm(id))?.hdg ?? (parseInt(id, 10) || 0) * 10;
    if (td.hdg != null && Math.abs(((td.hdg - crs + 540) % 360) - 180) > 35) continue;
    const dKm = distKm([lat, lon], [td.lat, td.lon]), brg = bearing([lat, lon], [td.lat, td.lon]);
    const along = dKm * 1000 * Math.cos(rad(brg - crs)), off = dKm * 1000 * Math.sin(rad(brg - crs)); // metres; off > 0 = right of the centreline
    if (along < -600 || Math.abs(off) > 120) continue;
    if (!best || Math.abs(off) < Math.abs(best.offM)) best = { rwy: id, distM: Math.round(along - (dispFt || 0) * FT_M), offM: Math.round(off * 10) / 10 };
  }
  return best;
}
// how it went, in plain words (no score: the VA does not grade landings)
export function landingWords(l) {
  if (!l) return null;
  const v = Math.abs(l.fpm ?? 0);
  const rate = v < 100 ? t("very soft") : v < 240 ? t("smooth") : v < 400 ? t("firm") : v < 600 ? t("hard") : t("very hard – have the aircraft checked");
  const zone = l.distM == null ? "" : l.distM < 150 ? t("short of the touchdown zone") : l.distM <= 900 ? t("in the touchdown zone") : t("long – beyond the touchdown zone");
  const line = l.offM == null ? "" : Math.abs(l.offM) <= 3 ? t("on the centreline") : t("{m} m {side} of the centreline", { m: nf(Math.abs(l.offM), 1), side: l.offM > 0 ? t("right") : t("left") });
  return { rate, zone, line, bad: v >= 600 || (l.g || 0) >= 2 };
}
export const landingTitle = (l) => `${nf(l.fpm)} fpm · ${nf(l.g || 1, 2)} G${l.bounces ? " · " + (l.bounces === 1 ? t("1 bounce") : t("{n} bounces", { n: l.bounces })) : ""}`;

let seenTd = null, noted = false;
async function onTouchdown(td) {
  const o = S.ofp, st = S.st; if (!o || !st || !td) return;
  if (!st.takeoff || st.onBlock) return; // only for this flight, between take-off and on-block
  const near = [o.dest, ...(o.altns || [])].filter((a) => a?.pos).sort((a, b) => distKm(a.pos, [td.lat, td.lon]) - distKm(b.pos, [td.lat, td.lon]))[0];
  if (!near || distKm(near.pos, [td.lat, td.lon]) > 15) return; // a touch-and-go somewhere else is not the landing
  if (st.td?.id !== td.id) { noted = false; st.landFob = liveFobOf(o) ?? st.landFob ?? null; }
  await Promise.all([loadThresholds(), loadRunways()]);
  st.td = { id: td.id, t: Math.round(td.t * 1000), icao: near.icao, fpm: td.fpm, g: td.g, bounces: td.bounces || 0, pitch: td.pitch ?? null, bank: td.bank ?? null,
    src: td.src, ...(placeTouchdown(near.icao, td) || {}) };
  saveFlight(o, st);
  if (td.done && !noted) {
    noted = true;
    const w = landingWords(st.td);
    notify({ app: "fly", ic: "plane", lv: w.bad ? "attn" : "ok", title: t("Landing {icao}", { icao: near.icao }) + " · " + landingTitle(st.td),
      text: [st.td.rwy && t("RWY {r}", { r: st.td.rwy }), w.rate, w.zone, w.line].filter(Boolean).join(" · "), tag: "landing-" + td.id });
  }
  emit();
}

// ---------- automatic fuel check from the simulator ----------
function autoCheck(now = Date.now()) {
  const o = S.ofp, st = S.st; if (!o || !st || S.liveFob == null || !st.takeoff || st.landing || !S.pr) return;
  const d = derived(now); if (!d) return;
  if (!(d.phase === "cruise" || (d.phase === "climb" && now - st.takeoff > 45 * 60e3))) return;
  const last = st.checks[st.checks.length - 1];
  if (last && now - last.t < 60 * 60e3) return;
  const c = addCheck(st, o, S.pr, S.liveFob, now, "sim");
  saveFlight(o, st);
  notify({ app: "fly", ic: "fuel", lv: c.dev < 0 ? "attn" : "ok", title: t("Fuel check from the simulator"),
    text: t("{fob} at {fix} · {d} against the plan", { fob: fmtW(c.fob, o), fix: c.fix || "—", d: fmtW(c.dev, o, { sign: true }) }), tag: "fuel-" + c.t });
}

export function startSimLive() {
  onSim(() => {
    const before = S.liveFob ?? null;
    S.liveFob = liveFobOf();
    const td = fresh() ? SIM.d.touchdown : null;
    const key = td ? `${td.id}:${td.bounces}:${td.done}:${td.g}` : null;
    if (td && key !== seenTd) { seenTd = key; onTouchdown(td); }
    autoCheck();
    if ((before == null) !== (S.liveFob == null)) emit();
  });
}
