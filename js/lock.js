// Lock screen: clock, flight widgets, notification cards and the live activity of the flight.
import { S, settings, derived, wxOf, logbook, departureStand } from "./data.js";
import { actions } from "./actions.js";
import { t, dateLong, getLang } from "./i18n.js";
import { esc, hhmmz, localHM, dur } from "./util.js";
import { fmtW } from "./units.js";
import { I } from "./icons.js";
import { tzOf, cityOf, aptDb } from "./tz.js";
import { sunTimes } from "./sun.js";
import { SIM } from "./sim.js";
import { duties, preflight, deskUnread } from "./crew.js";

const LOGO = "https://pics.avs.io/480/160/JU.png"; // Air Serbia logo, loaded at display time (not part of this project)

export function brand() {
  // "Virtual" under the logo: this is a virtual airline, not Air Serbia
  return `<span class="vbrand"><img src="${LOGO}" alt="Air Serbia" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'word',textContent:'AIR SERBIA'}))"><span class="vword">Virtual</span></span>`;
}

export function noteHtml(a) {
  const col = a.lv === "red" ? "var(--red)" : a.lv === "attn" ? "var(--warn)" : a.lv === "ok" ? "var(--ok)" : "var(--accent)";
  return `<div class="note ${a.lv === "red" ? "red" : ""}" data-open="${a.app || ""}" data-tab="${a.tab || ""}"><div class="ic" style="background:color-mix(in srgb, ${col} 18%, transparent);color:${col}">${I[a.ic] || I.plane}</div>
    <div><b>${esc(a.title)}</b><span>${esc(a.text || "")}</span></div></div>`;
}

export function flightWidget(o, d, now = Date.now()) {
  if (!o) return `<div class="wdg"><div class="lbl">${t("Flight")}</div><div style="margin-top:6px" class="dim">${t("No flight loaded")}</div></div>`;
  const ph = d?.phase;
  const label = ph === "onblock" ? t("Last flight") : ph && ph !== "preflight" ? t("In flight") : t("Next flight");
  return `<div class="wdg"><div class="lbl">${label}</div>
    <div class="route" style="margin-top:6px">${esc(o.dep?.icao)}<span class="arr">→</span>${esc(o.dest?.icao)}</div>
    <div style="font:700 15px var(--f-num);margin-top:2px">${esc(o.iataNo || o.callsign)} <span class="dim" style="font-weight:500">· ${esc(o.callsign)}</span></div>
    <div class="dim" style="font-size:13px;margin-top:2px">${esc(o.type)}${o.reg ? " · " + esc(o.reg) : ""}${o.pax ? " · " + t("{n} pax", { n: o.pax }) : ""}</div>${countdown(o, now)}</div>`;
}
// before off-block: time to the TOBT from vIFF CDM, else to the planned departure (STD)
function countdown(o, now) {
  const tobt = S.cdm?.tobt, std = o.times?.out, target = tobt || std, lbl = tobt ? "TOBT" : "STD";
  if (!target || S.st?.offBlock || target - now > 24 * 36e5) return "";
  const late = now > target, ms = Math.abs(target - now), h = Math.floor(ms / 36e5), m = Math.floor((ms % 36e5) / 6e4);
  const txt = (h ? h + " h " : "") + m + " min", ds = departureStand();
  const where = ds?.state === "parked" ? `${ds.gate ? t("Gate") : t("Stand")} ${esc(ds.ref)} · ` : "";
  return `<div class="cd${late ? " late" : ""}"><span>${late ? t("{x} passed", { x: lbl }) : t("{x} in", { x: lbl })}</span><b>${late ? "+" : ""}${txt}</b><span class="dim">${where}${lbl} ${hhmmz(target)}</span></div>`;
}

export function timesWidget(o, now) {
  const row = (lbl, time, apt) => {
    const w = apt ? wxOf(apt) : null;
    return `<div class="row"><span class="lbl">${esc(lbl)}</span><span class="v">${time}</span><span>${w?.cat ? `<span class="cat ${w.cat}">${w.cat}</span> ` : ""}<span class="dim num" style="font-size:12px">${w ? (w.wdir != null ? String(w.wdir).padStart(3, "0") : w.vrb ? "VRB" : "") + (w.wspd != null ? "/" + w.wspd : "") + (w.temp != null ? " · " + w.temp + "°" : "") : ""}</span></span></div>`;
  };
  return `<div class="wdg">${row("UTC", hhmmz(now).slice(0, 5), null)}${o ? row(o.dep.icao, localHM(now, tzOf(o.dep)), o.dep.icao) + row(o.dest.icao, localHM(now, tzOf(o.dest)), o.dest.icao) : ""}</div>`;
}

export function todayWidget(now) {
  const day = new Date(now).toISOString().slice(0, 10);
  const today = logbook().filter((e) => new Date(e.date).toISOString().slice(0, 10) === day);
  const legs = today.length + (S.ofp && !S.st?.logged && S.st?.offBlock ? 1 : 0);
  if (!legs) return "";
  return `<div class="wdg" style="display:flex;gap:10px;align-items:center"><div style="width:26px;height:26px;color:var(--accent)">${I.plane}</div>
    <div style="font-size:13.5px"><b>${t(legs === 1 ? "{n} flight today" : "{n} flights today", { n: legs })}</b>${today.length ? `<span class="dim"> · ${today.map((e) => esc(e.flightNo)).slice(0, 3).join(", ")}</span>` : ""}</div></div>`;
}

export function liveHtml(o, d, now) {
  if (!o || !d) return "";
  const st = S.st, pct = d.pct * 100;
  const offTxt = st.takeoff ? t("off {t}", { t: hhmmz(st.takeoff) }) : st.offBlock ? t("out {t}", { t: hhmmz(st.offBlock) }) : t("STD {t}", { t: hhmmz(o.times.out) });
  const etaTxt = st.onBlock ? t("in {t}", { t: hhmmz(st.onBlock) }) : st.landing ? t("on {t}", { t: hhmmz(st.landing) }) : t("ETA {t}", { t: hhmmz(d.est.on) });
  const fob = d.fs.last ? `${t("FOB")} <b>${fmtW(d.fs.last.fob, o, { bare: true })}</b> <span style="color:${d.fs.last.dev < 0 ? "var(--warn)" : "var(--ok)"}">${fmtW(d.fs.last.dev, o, { sign: true, bare: true })}</span>` : "";
  const facts = [
    `<b>${esc(o.iataNo || o.callsign)}</b>`,
    d.next ? `${esc(d.next.ident)} <b>${hhmmz(d.nextEta)}</b>` : `<b>${esc(t(PHASE[d.phase] || d.phase))}</b>`,
    S.pilot && st.takeoff && !st.landing ? `<b>FL${String(Math.round(S.pilot.altitude / 100)).padStart(3, "0")}</b>` : "",
    fob, st.takeoff && !st.landing ? `<b>${Math.round(d.toGo).toLocaleString()}</b> NM` : "",
    settings.demo ? `<span class="warn">DEMO</span>` : S.pilot ? `<span class="ok">VATSIM ✓</span>` : `<span class="dim">VATSIM —</span>`,
  ].filter(Boolean);
  return `<div class="live" data-open="fly"><div class="ends">
    <div class="apt">${esc(o.dep.icao)}<small>${offTxt}</small></div>
    <div class="prog"><i style="width:${pct}%"></i><b style="left:${pct}%"></b></div>
    <div class="apt r">${esc(o.dest.icao)}<small>${etaTxt}</small></div></div>
    <div class="facts">${facts.map((x) => `<span>${x}</span>`).join("")}</div></div>`;
}

export const PHASE = { preflight: "At the gate", taxiout: "Taxi out", climb: "Climb", cruise: "Cruise", descent: "Descent", approach: "Approach", taxiin: "Taxi in", onblock: "On block" };

// battery only where the browser tells it (Chrome, Edge) – never made up
let BAT = null;
navigator.getBattery?.().then((b) => { const u = () => { BAT = { l: b.level, c: b.charging }; }; u(); b.addEventListener("levelchange", u); b.addEventListener("chargingchange", u); }).catch(() => {});

// where the pilot is: the departure until take-off, then the destination; without a flight the home base
function here(o) {
  if (o) { const a = S.st?.takeoff ? o.dest : o.dep; return { icao: a.icao, city: cityOf(a) || a.icao, pos: a.pos || aptDb(a.icao), tz: tzOf(a) }; }
  const b = S.routes?.base || "LYBE", db = aptDb(b);
  return db ? { icao: b, city: db[2] || b, pos: [db[0], db[1]], tz: db[3] } : null;
}
function infoLine(o, now) {
  const h = here(o), bits = [];
  if (h) {
    const w = wxOf(h.icao);
    if (w) bits.push(`<span class="lk-i"><i>${I.wx}</i><b>${esc(h.city)}</b>${w.temp != null ? ` ${w.temp}°` : ""}${w.wspd != null ? ` · ${w.vrb ? "VRB" : String(w.wdir ?? 0).padStart(3, "0")}/${w.wspd}${w.gust ? "G" + w.gust : ""}` : ""}${w.cat ? ` <span class="cat ${w.cat}">${w.cat}</span>` : ""}</span>`);
    const pos = Array.isArray(h.pos) ? h.pos : null;
    if (pos) {
      const s = sunTimes(pos[0], pos[1], now);
      bits.push(s.polar ? `<span class="lk-i"><i>${I.sun}</i>${s.polar === "day" ? t("Sun all day") : t("No sunrise today")}</span>`
        : `<span class="lk-i" title="${esc(h.icao)}"><i>${I.sun}</i>↑ ${localHM(s.rise, h.tz)} · ↓ ${localHM(s.set, h.tz)}${w ? "" : ` <span class="dim">${esc(h.icao)}</span>`}</span>`);
    }
  }
  const d = duties().find((x) => x.end > now);
  if (d) bits.push(`<span class="lk-i" data-open="ops" data-tab="roster"><i>${I.clock}</i>${now >= d.report ? t("On duty until {t}", { t: hhmmz(d.end) }) : t("Next duty {t}", { t: hhmmz(d.report) })} · ${esc(d.legs.map((l) => l.no).join(" · "))}</span>`);
  return bits.length ? `<div class="lk-info">${bits.join("")}</div>` : "";
}
// rings: battery, connection (VATSIM, and the simulator when a bridge is set) and the crew desk (preflight list, unread messages)
const ring = (pct, inner, label, cls = "", open = "") => {
  const r = 26, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct ?? 0));
  return `<div class="lk-ring ${cls}"${open}><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="${r}" class="bg"/><circle cx="32" cy="32" r="${r}" class="fg" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 32 32)"/></svg><b>${inner}</b><span>${esc(label)}</span></div>`;
};
function rings() {
  const out = [];
  if (BAT) out.push(ring(BAT.l, `${Math.round(BAT.l * 100)}`, BAT.c ? t("Charging") : t("Battery"), BAT.c ? "ok" : BAT.l <= 0.2 ? "low" : ""));
  const vat = settings.demo || !!S.pilot;
  out.push(ring(vat ? 1 : 0, vat ? "✓" : "—", "VATSIM", vat ? "ok" : "off"));
  if (SIM.base) out.push(ring(SIM.ok ? 1 : 0, SIM.ok ? "✓" : "—", t("Simulator"), SIM.ok ? "ok" : "off"));
  const p = preflight(), u = deskUnread();
  out.push(ring(p.done / p.all, u ? `<em>${u}</em>` : `${p.done}/${p.all}`, t("Crew Desk"), p.done === p.all ? "ok" : "", ` data-open="ops" data-tab="edesk"`));
  return `<div class="lk-rings">${out.join("")}</div>`;
}

export function renderLock(el, now = Date.now()) {
  const o = S.ofp, d = derived(now);
  const acts = actions(now).slice(0, 4);
  const parts = new Intl.DateTimeFormat(getLang() === "en" ? "en-GB" : getLang() === "sr" ? "sr-Latn-RS" : "de-DE", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const hh = parts.find((p) => p.type === "hour")?.value || "", mm = parts.find((p) => p.type === "minute")?.value || "";
  el.innerHTML = `
    <div class="lk-left">${flightWidget(o, d, now)}${timesWidget(o, now)}${todayWidget(now)}</div>
    <div class="lk-clock"><div class="lock-ic">${I.lock}</div><div class="lk-date">${esc(dateLong(now))}</div>
      <div class="lk-time" aria-label="${hh}:${mm}"><span>${hh}</span><span>${mm}</span></div>
      ${infoLine(o, now)}${rings()}
      <div class="lk-brand">${brand()}</div></div>
    <div class="lk-right">${acts.map(noteHtml).join("")}</div>
    ${liveHtml(o, d, now)}
    <div class="lk-hint">${t("Swipe up or tap to unlock")}</div>`;
}
