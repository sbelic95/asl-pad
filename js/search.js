// Search on the home screen (pull down or the search field): an answer card (airline, airport or the spelling of a code),
// flights of the timetable, airports of the network, aircraft of the fleet and apps. Only real data of the pad.
import { S, wxOf } from "./data.js";
import { t, LOCALE } from "./i18n.js";
import { esc, hhmmz, localHM } from "./util.js";
import { I, APP_ICONS } from "./icons.js";
import { tzOf, aptDb } from "./tz.js";
import { sunTimes } from "./sun.js";
import { schedule, departures, fleetAll } from "./booking.js";
import { HOME_APPS, installed } from "./home.js";
import { ABC, NUM } from "./apps/reference.js";
import { showTimetable } from "./apps/ops.js";
import { metarFor } from "./apps/weather.js";
import { sheet } from "./sheet.js";

// airlines the pad knows (ICAO, IATA, name, radio callsign, country); callsign only where it is certain
export const AIRLINES = {
  ASL: ["JU", "Air Serbia", "AIR SERBIA", "Serbia"], DLH: ["LH", "Lufthansa", "LUFTHANSA", "Germany"], AUA: ["OS", "Austrian Airlines", "AUSTRIAN", "Austria"],
  SWR: ["LX", "Swiss", "SWISS", "Switzerland"], THY: ["TK", "Turkish Airlines", "TURKISH", "Türkiye"], AFR: ["AF", "Air France", "AIRFRANS", "France"],
  KLM: ["KL", "KLM", "KLM", "Netherlands"], BAW: ["BA", "British Airways", "SPEEDBIRD", "United Kingdom"], UAE: ["EK", "Emirates", "EMIRATES", "United Arab Emirates"],
  QTR: ["QR", "Qatar Airways", "QATARI", "Qatar"], WZZ: ["W6", "Wizz Air", "WIZZ AIR", "Hungary"], EZY: ["U2", "easyJet", "EASY", "United Kingdom"],
  RYR: ["FR", "Ryanair", "RYANAIR", "Ireland"], LOT: ["LO", "LOT Polish Airlines", "", "Poland"], CTN: ["OU", "Croatia Airlines", "CROATIA", "Croatia"],
  ROT: ["RO", "TAROM", "TAROM", "Romania"], AEE: ["A3", "Aegean Airlines", "AEGEAN", "Greece"], TAP: ["TP", "TAP Air Portugal", "AIR PORTUGAL", "Portugal"],
  IBE: ["IB", "Iberia", "IBERIA", "Spain"], ITY: ["AZ", "ITA Airways", "ITARROW", "Italy"], SAS: ["SK", "SAS Scandinavian Airlines", "SCANDINAVIAN", "Denmark · Norway · Sweden"],
  FIN: ["AY", "Finnair", "FINNAIR", "Finland"], CSA: ["OK", "Czech Airlines", "", "Czechia"], AAL: ["AA", "American Airlines", "AMERICAN", "United States"],
  UAL: ["UA", "United Airlines", "UNITED", "United States"], DAL: ["DL", "Delta Air Lines", "DELTA", "United States"], ETD: ["EY", "Etihad Airways", "ETIHAD", "United Arab Emirates"],
  FDB: ["FZ", "flydubai", "", "United Arab Emirates"],
};
export const spell = (s) => [...String(s).toUpperCase()].map((c) => (c >= "A" && c <= "Z" ? ABC[c.charCodeAt(0) - 65] : c >= "0" && c <= "9" ? NUM[+c] : "")).filter(Boolean).join(" ");
const norm = (s) => String(s || "").toUpperCase().replace(/\s+/g, "");
const NET = () => S.routes?.airports || {};

export function airlineFor(q) {
  const Q = norm(q); if (Q.length < 2) return null;
  for (const [icao, [iata, name, cs, country]] of Object.entries(AIRLINES)) {
    if (Q === icao || Q === iata || (Q.length >= 3 && (norm(name).startsWith(Q) || (cs && norm(cs).startsWith(Q))))) return { icao, iata, name, cs, country };
  }
  return null;
}
export function results(q, now = Date.now()) {
  const Q = norm(q); if (!Q) return null;
  const al = airlineFor(q);
  // flights: flight number (JU500), callsign (ASL…), the number alone or an airport of the network
  const fMatch = (f) => norm(f.no) === Q || norm(f.cs) === Q || norm(f.no).startsWith(Q) || norm(f.cs).startsWith(Q) || (/^\d+$/.test(Q) && norm(f.no).replace(/^\D+/, "").startsWith(Q)) || (Q.length === 4 && (f.dep === Q || f.arr === Q));
  const fl = Q.length >= 2 && !al ? departures(now - 30 * 60e3, now + 8 * 864e5, fMatch).slice(0, 6) : [];
  const apts = Object.entries(NET()).filter(([icao, a]) => icao.startsWith(Q) || (Q.length >= 3 && (norm(a.name).includes(Q) || norm(a.full).includes(Q)))).slice(0, 6);
  const acs = Q.length >= 2 ? fleetAll().filter((a) => norm(a.reg).includes(Q) || norm(a.reg).replace("-", "").includes(Q) || norm(a.type) === Q || norm(a.name).includes(Q)).slice(0, 6) : [];
  const apps = HOME_APPS.filter((a) => installed(a.id) && (norm(t(a.name)).includes(Q) || norm(a.name).includes(Q))).slice(0, 6);
  return { al, fl, apts, acs, apps };
}

let C = null;
export function initSearch(ctx) { C = ctx; }
export function openSearch() {
  if (document.querySelector(".srch")) return;
  const el = document.createElement("div"); el.className = "srch";
  el.innerHTML = `<div class="srch-bar"><label><i>${I.search}</i><input type="search" placeholder="${t("Search flights, airports, aircraft, airlines and apps")}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button class="btn" data-x>${t("Cancel")}</button></div><div class="srch-res"></div>`;
  document.getElementById("pad").appendChild(el);
  const inp = el.querySelector("input"), res = el.querySelector(".srch-res");
  const draw = () => { res.innerHTML = view(inp.value); };
  inp.addEventListener("input", draw);
  inp.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); if (e.key === "Enter") el.querySelector(".srch-res [data-go]")?.click(); });
  el.addEventListener("click", (e) => {
    if (e.target.closest("[data-x]") || e.target === el) { close(); return; }
    const g = e.target.closest("[data-go]"); if (!g) return;
    const [k, v, x] = g.dataset.go.split("|");
    if (k === "app") { close(); C.openApp(v); }
    if (k === "tt") { showTimetable(v, "dep", x ? +x : null); close(); C.openApp("ops", "timetable"); }
    if (k === "apt") airportSheet(v);
    if (k === "fleet") { close(); C.openApp("ops", "fleet"); }
  });
  requestAnimationFrame(() => el.classList.add("on")); setTimeout(() => inp.focus(), 60); draw();
}
export function closeSearch() { document.querySelector(".srch")?.remove(); }
const close = closeSearch;

function view(q) {
  const r = results(q), now = Date.now();
  if (!r) return `<div class="srch-tip dim">${t("Try JU500, ASL, Frankfurt, EDDF, YU-APA or Weather")}</div>`;
  const out = [], sec = (lbl, rows) => rows.length && out.push(`<div class="srch-sec"><div class="lbl">${lbl}</div>${rows.join("")}</div>`);
  // answer: airline, else airport, else the spelling of the code
  const Q = norm(q), apt = NET()[Q] || (Q.length === 4 && aptDb(Q) ? { name: aptDb(Q)[2], full: "" } : null);
  if (r.al) {
    const a = r.al, ours = a.icao === "ASL", n = ours ? schedule().length : 0;
    out.push(`<div class="srch-ans"><div class="lbl">${t("Answer")}</div><div class="dim sm">${ours ? t("Airline · flies at Air Serbia Virtual") : t("Airline")}</div><h3>${esc(a.name)}</h3>
      <div class="kv">ICAO <b>${a.icao}</b> · IATA <b>${a.iata}</b>${a.cs ? ` · ${t("Callsign")} <b>${esc(a.cs)}</b>` : ""} · ${esc(t(a.country))}</div>
      <div class="sp"><b>${a.icao}</b> ${esc(spell(a.icao))}</div><div class="sp"><b>${a.iata}</b> ${esc(spell(a.iata))}</div>${ours && n ? `<div class="dim sm" style="margin-top:6px">${t("{n} flights in the timetable", { n })}</div>` : ""}</div>`);
  } else if (apt) {
    out.push(`<button class="srch-ans" data-go="apt|${Q}"><div class="lbl">${t("Answer")}</div><div class="dim sm">${t("Airport")}${NET()[Q] ? " · Air Serbia Virtual" : ""}</div><h3>${esc(apt.full || apt.name)}</h3><div class="sp"><b>${Q}</b> ${esc(spell(Q))}</div></button>`);
  } else if (/^[A-Z0-9]{2,7}$/.test(Q)) {
    out.push(`<div class="srch-ans"><div class="lbl">${t("Spelling")}</div><div class="sp"><b>${esc(Q)}</b> ${esc(spell(Q))}</div></div>`);
  }
  const dF = new Intl.DateTimeFormat(LOCALE(), { day: "2-digit", month: "2-digit", timeZone: "UTC" });
  sec(t("Flights"), r.fl.map(({ f, off }) => `<button class="srch-row" data-go="tt|${f.dep}|${((new Date(off).getUTCDay() + 6) % 7) + 1}"><i>${I.plane}</i><b>${esc(f.no)}</b><span>${esc(f.dep)}–${esc(f.arr)}</span><span class="dim">${esc(f.cs)} · ${esc(f.type || "")}</span><span class="num dim r">${dF.format(off)} ${hhmmz(off)}</span></button>`));
  sec(t("Airports"), r.apts.map(([icao, a]) => `<button class="srch-row" data-go="apt|${icao}"><i>${I.gate || I.plane}</i><b>${icao}</b><span>${esc(a.name)}</span><span class="dim">${esc(a.full || "")}</span><span class="num dim r">${localHM(now, tzOf({ icao }))}</span></button>`));
  sec(t("Aircraft"), r.acs.map((a) => `<button class="srch-row" data-go="fleet|${esc(a.reg)}"><i>${I.plane}</i><b>${esc(a.reg)}</b><span>${esc(a.type)}</span><span class="dim">${esc(a.name || "")}</span></button>`));
  sec(t("Apps"), r.apps.map((a) => `<button class="srch-row srch-app" data-go="app|${a.id}"><i class="ai">${APP_ICONS[a.icon]}</i><b>${esc(t(a.name))}</b></button>`));
  return out.join("") || `<div class="srch-tip dim">${t("No results for “{q}”", { q: esc(q) })}</div>`;
}

// an airport of the network: local time, sunrise and sunset, weather and the way to its timetable
function airportSheet(icao) {
  const a = NET()[icao] || {}, db = aptDb(icao), pos = a.lat != null ? [a.lat, a.lon] : db ? [db[0], db[1]] : null, tz = tzOf({ icao }), now = Date.now();
  const s = pos ? sunTimes(pos[0], pos[1], now) : null, metar = wxOf(icao)?.raw || metarFor(icao);
  const deps = schedule().filter((f) => f.dep === icao).length, arrs = schedule().filter((f) => f.arr === icao).length;
  sheet(`<div class="lbl">${t("Airport")} · ${esc(spell(icao))}</div><h2 style="margin:4px 0 2px">${esc(a.full || a.name || db?.[2] || icao)}</h2><div class="dim">${esc(icao)}${a.name ? " · " + esc(a.name) : ""}</div>
    <div class="srch-kv"><div><span class="lbl">${t("Local time")}</span><b class="num">${localHM(now, tz)}</b></div>
      ${s && !s.polar ? `<div><span class="lbl">${t("Sunrise")}</span><b class="num">${localHM(s.rise, tz)}</b></div><div><span class="lbl">${t("Sunset")}</span><b class="num">${localHM(s.set, tz)}</b></div>` : ""}
      <div><span class="lbl">${t("Timetable")}</span><b class="num">${deps} / ${arrs}</b><small class="dim">${t("departures / arrivals per week")}</small></div></div>
    ${metar ? `<div class="lbl" style="margin-top:12px">METAR</div><div class="wx-raw">${esc(metar)}</div>` : ""}
    <div style="display:flex;gap:10px;margin-top:16px">${deps + arrs ? `<button class="btn pri" data-srtt>${t("Timetable")}</button>` : ""}<button class="btn" data-close>${t("Close")}</button></div>`,
  (e, done) => { if (!e.target.closest("[data-srtt]")) return; showTimetable(icao); done(); closeSearch(); C.openApp("ops", "timetable"); });
}
