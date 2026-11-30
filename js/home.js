// Home screen: widgets on the left, apps and the dock.
import { S, settings, derived, wxOf, saveSettings } from "./data.js";
import { career, careerHtml } from "./career.js";
import { actions } from "./actions.js";
import { t, LOCALE, loc } from "./i18n.js";
import { esc, store, hhmmz } from "./util.js";
import { sheet } from "./sheet.js";
import { APP_ICONS, I } from "./icons.js";
import { flightWidget, timesWidget, todayWidget, liveHtml } from "./lock.js";
import { cityOf } from "./tz.js";
import { planCard, suggestCard, vamBookingCard } from "./booking.js";
import { pilot } from "./account.js";
import { weatherWidget } from "./apps/weather.js";
import { calendarWidget } from "./apps/calendar.js";
import { unreadMail } from "./apps/mail.js";

// every app of the pad with its group (the home pages) – "core" apps cannot be removed in the App Store
export const GROUPS = [["ops", "Operations"], ["crew", "Crew & community"], ["net", "Network & weather"], ["tools", "Tools & device"]];
export const HOME_APPS = [
  { id: "fly", name: "ASL Fly", icon: "fly", g: "ops", core: true }, { id: "ops", name: "ASL Ops", icon: "ops", g: "ops", core: true },
  { id: "apt", name: "Airport", icon: "airport", g: "ops" }, { id: "log", name: "Logbook", icon: "log", g: "ops", core: true },
  { id: "kneeboard", name: "Kneeboard", icon: "kneeboard", g: "ops" }, { id: "manuals", name: "Manuals", icon: "manuals", g: "ops" },
  { id: "calendar", name: "Calendar", icon: "calendar", g: "ops" }, { id: "cabin", name: "Cabin", icon: "cabin", g: "ops" },
  { id: "simbrief", name: "SimBrief", icon: "simbrief", g: "ops" },
  { id: "checklist", name: "Checklist", icon: "checklist", g: "ops" }, { id: "landing", name: "Landing", icon: "landing", g: "ops" },
  { id: "turnaround", name: "Turnaround", icon: "turnaround", g: "ops" }, { id: "fenix", name: "Fenix EFB", icon: "fenix", g: "ops" },
  { id: "mail", name: "Mail", icon: "mail", g: "crew" }, { id: "messages", name: "Messages", icon: "messages", g: "crew" },
  { id: "academy", name: "Academy", icon: "academy", g: "crew" }, { id: "news", name: "News", icon: "news", g: "crew" },
  { id: "photos", name: "Photos", icon: "photos", g: "crew" }, { id: "scenery", name: "Scenery", icon: "scenery", g: "crew" },
  { id: "radar", name: "VATSIM Radar", icon: "radar", g: "net" }, { id: "ivao", name: "IVAO Radar", icon: "ivao", g: "net" },
  { id: "weather", name: "Weather", icon: "weather", g: "net" },
  { id: "clock", name: "Clock", icon: "clock", g: "tools" }, { id: "calc", name: "Calculator", icon: "calc", g: "tools" },
  { id: "reference", name: "Reference", icon: "reference", g: "tools" }, { id: "browser", name: "Browser", icon: "browser", g: "tools" },
  { id: "downloads", name: "Downloads", icon: "downloads", g: "tools" }, { id: "store", name: "App Store", icon: "store", g: "tools", core: true },
  { id: "settings", name: "Settings", icon: "settings", g: "tools", core: true },
];
// the pilot's own order of the apps per page (settings.homeLayout); new apps join their default page at the end
export function appsOf(g) {
  const L = settings.homeLayout || {}, placed = new Set(Object.values(L).flat());
  const own = (L[g] || []).map((id) => HOME_APPS.find((a) => a.id === id)).filter(Boolean);
  return [...own, ...HOME_APPS.filter((a) => a.g === g && !placed.has(a.id))].filter((a) => installed(a.id));
}
const layoutNow = () => Object.fromEntries(GROUPS.map(([g]) => [g, appsOf(g).map((a) => a.id)]));
// ---------- edit mode: hold an app, drag it to another place or onto a page dot; undo and redo ----------
const ED = { on: false, undo: [], redo: [], drag: null };
export const homeEditing = () => ED.on;
const snap = () => ({ layout: settings.homeLayout ? JSON.parse(JSON.stringify(settings.homeLayout)) : null, off: [...(settings.appsOff || [])] });
function apply(sn) { saveSettings({ homeLayout: sn.layout, appsOff: sn.off }); }
function change(fn) { ED.undo.push(snap()); ED.redo = []; fn(); }
export function homeEdit(cmd) {
  if (cmd === "on") { ED.on = true; ED.undo = []; ED.redo = []; }
  if (cmd === "done") ED.on = false;
  if (cmd === "undo" && ED.undo.length) { ED.redo.push(snap()); apply(ED.undo.pop()); }
  if (cmd === "redo" && ED.redo.length) { ED.undo.push(snap()); apply(ED.redo.pop()); }
}
function moveApp(id, g, before) {
  change(() => {
    const L = layoutNow(); for (const k in L) L[k] = L[k].filter((x) => x !== id);
    const list = L[g], i = before ? list.indexOf(before) : -1; list.splice(i < 0 ? list.length : i, 0, id);
    saveSettings({ homeLayout: L });
  });
}
export function removeApp(id) { const a = HOME_APPS.find((x) => x.id === id); if (!a || a.core) return; change(() => saveSettings({ appsOff: [...new Set([...(settings.appsOff || []), id])] })); }
// pointer handling of the home screen in edit mode (positions relative to the pad – it may sit in a frame)
export function homeGestures(el, rerender) {
  let hold = null, h0 = null;
  el.addEventListener("pointerdown", (e) => {
    const ic = e.target.closest(".hm-apps .app-ic"); if (!ic || e.target.closest(".ic-del")) return;
    const id = ic.dataset.app, x = e.clientX, y = e.clientY;
    // hold: the edit mode starts and the app can be dragged at once, without lifting the finger
    const start = () => { hold = null; if (!ED.on) { homeEdit("on"); navigator.vibrate?.(15); rerender(); } ED.drag = { id, x, y, ghost: null }; };
    if (!ED.on) { hold = setTimeout(start, 550); h0 = [x, y]; return; }
    ED.drag = { id: ic.dataset.app, x: e.clientX, y: e.clientY, ghost: null };
  });
  el.addEventListener("pointermove", (e) => {
    if (hold && Math.hypot(e.clientX - h0[0], e.clientY - h0[1]) > 10) { clearTimeout(hold); hold = null; }
    const D = ED.drag; if (!D) return;
    if (!D.ghost) {
      if (Math.hypot(e.clientX - D.x, e.clientY - D.y) < 8) return;
      const src = el.querySelector(`.hm-apps [data-app="${D.id}"]`); if (!src) { ED.drag = null; return; }
      D.ghost = src.cloneNode(true); D.ghost.classList.add("ic-ghost"); src.classList.add("ic-src"); document.getElementById("pad").appendChild(D.ghost);
    }
    const pad = document.getElementById("pad").getBoundingClientRect();
    D.ghost.style.transform = `translate(${e.clientX - pad.left - 52}px, ${e.clientY - pad.top - 48}px) scale(1.08)`;
    el.querySelectorAll(".drop-b,.drop-a,.drop-pg").forEach((x) => x.classList.remove("drop-b", "drop-a", "drop-pg"));
    const tg = document.elementFromPoint(e.clientX, e.clientY);
    const dot = tg?.closest(".hm-dots [data-page]"), ic = tg?.closest(".hm-apps .app-ic");
    if (dot) dot.classList.add("drop-pg");
    else if (ic && ic.dataset.app !== D.id) { const r = ic.getBoundingClientRect(); ic.classList.add(e.clientX < r.left + r.width / 2 ? "drop-b" : "drop-a"); }
  });
  const end = (e) => {
    clearTimeout(hold); hold = null;
    const D = ED.drag; ED.drag = null; if (!D) return;
    if (!D.ghost) return; D.ghost.remove();
    const tg = document.elementFromPoint(e.clientX, e.clientY), dot = tg?.closest(".hm-dots [data-page]"), ic = tg?.closest(".hm-apps .app-ic");
    if (dot) moveApp(D.id, GROUPS[+dot.dataset.page][0]);
    else if (ic && ic.dataset.app !== D.id) {
      const r = ic.getBoundingClientRect(), list = appsOf(GROUPS[page][0]).map((a) => a.id).filter((x) => x !== D.id), i = list.indexOf(ic.dataset.app);
      moveApp(D.id, GROUPS[page][0], e.clientX < r.left + r.width / 2 ? ic.dataset.app : list[i + 1]);
    } else if (tg?.closest(".hm-apps")) moveApp(D.id, GROUPS[page][0]);
    rerender();
  };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
}
export const installed = (id) => { const a = HOME_APPS.find((x) => x.id === id); return !!a && (a.core || !(settings.appsOff || []).includes(id)); };
const DOCK = ["fly", "ops", "log", "settings"];
let page = store.get("asl.page", 0);
export function homePage(to, rel) { page = Math.max(0, Math.min(GROUPS.length - 1, rel ? page + to : to)); store.set("asl.page", page); }

function greeting(now) {
  const h = new Date(now).getHours();
  return h < 5 ? t("Good night") : h < 12 ? t("Good morning") : h < 18 ? t("Good afternoon") : t("Good evening");
}
const icon = (a, badge, ed) => `<button class="app-ic" data-app="${a.id}"><div class="ico">${ed && !a.core ? `<span class="ic-del" data-del="${a.id}" aria-label="${t("Remove")}">−</span>` : badge ? `<span class="badge">${badge}</span>` : ""}${APP_ICONS[a.icon]}</div><span>${esc(t(a.name))}</span></button>`;

export function renderHome(el, now = Date.now()) {
  if (ED.drag?.ghost) return; // an app is being dragged
  const o = S.ofp, d = derived(now);
  const urgent = actions(now).filter((a) => a.lv === "red" || a.lv === "attn");
  const badges = { ops: urgent.filter((a) => a.app === "ops").length, fly: urgent.filter((a) => a.app === "fly").length, mail: installed("mail") ? unreadMail() : 0 };
  const sub = o ? t("{f} to {city} today", { f: o.iataNo || o.callsign, city: cityOf(o.dest) || o.dest?.icao }) : t("No flight loaded");
  el.innerHTML = `
    <div class="hm-widgets">
      <div><p class="hm-greet">${esc(greeting(now))}, ${pilot()?.first ? esc(pilot().first) : t("Captain")}</p><div class="hm-sub">${esc(sub)}</div>${show("wx") ? wxHere(o, d) : ""}${show("career") ? careerHtml(career()) + (pilot()?.rank ? `<div class="hm-vam"><span class="lbl">VATSIM</span> <b>${esc(pilot().rank)}</b></div>` : "") : ""}</div>
      ${flightWidget(o, d, now)}${timesWidget(o, now)}${todayWidget(now)}${show("wwx") ? weatherWidget() : ""}${show("wcal") ? calendarWidget() : ""}
    </div>
    <div class="hm-main">
      <div class="hm-pages"><div class="hm-pg-head"><span class="hm-pg-name lbl">${t(GROUPS[page][1])}</span>
          ${ED.on ? `<span class="hm-ed"><button class="rbtn" data-ed="undo" ${ED.undo.length ? "" : "disabled"} title="${t("Undo")}">${I.undo}</button><button class="rbtn" data-ed="redo" ${ED.redo.length ? "" : "disabled"} title="${t("Redo")}">${I.redo}</button><button class="btn pri small" data-ed="done">${t("Done")}</button></span>`
            : `<button class="hm-search" data-search>${I.search}<span>${t("Search")}</span></button>`}</div>
        <div class="hm-apps${ED.on ? " editing" : ""}">${appsOf(GROUPS[page][0]).map((a) => icon(a, badges[a.id], ED.on)).join("")}</div>
        <div class="hm-dots">${GROUPS.map((g, i) => `<button class="${i === page ? "on" : ""}" data-page="${i}" aria-label="${esc(t(g[1]))}"></button>`).join("")}</div></div>
      <div class="hm-board">${boardOrder().filter(show).map((k) => BOARD[k](o, now, d)).join("")}</div>
    </div>
    <div class="dock">${DOCK.map((id) => icon(HOME_APPS.find((a) => a.id === id), badges[id])).join("")}</div>`;
}

// cards the pilot can hide (Settings → Home screen); the cards of the board can also be sorted
export const HOME_CARDS = [["wwx", "Weather widget"], ["wcal", "Calendar widget"], ["wx", "Weather here"], ["career", "Career"], ["vbook", "Your booking"], ["plan", "Flight plan"], ["suggest", "Suggested for you"], ["notices", "Notices"], ["events", "Network events"]];
const BOARD = { vbook: (o, now) => vamBookingCard(now), plan: (o, now) => planCard(o, now), suggest: (o, now) => suggestCard(now), notices: (o, now, d) => noticesCard(now, d), events: (o, now) => eventsCard(o, now) };
export const BOARD_DEFAULT = ["vbook", "plan", "suggest", "notices", "events"];
export function boardOrder() { const o = (settings.homeOrder || []).filter((k) => BOARD[k]); return [...o, ...BOARD_DEFAULT.filter((k) => !o.includes(k))]; }
const show = (k) => !(settings.homeHide || []).includes(k);

// ---------- weather where you are: departure until take-off, then destination ----------
function wxHere(o, d) {
  if (!o) return "";
  const apt = d && S.st?.takeoff ? o.dest : o.dep, w = wxOf(apt.icao);
  if (!w) return "";
  const wind = w.wspd != null ? `${w.vrb ? "VRB" : String(w.wdir ?? 0).padStart(3, "0")}/${w.wspd}${w.gust ? "G" + w.gust : ""} kt` : "";
  const bits = [w.temp != null ? `${w.temp}°` : "", wind, w.qnh ? `Q${w.qnh}` : ""].filter(Boolean);
  return `<div class="hm-wx"><span class="i">${I.wx}</span><b>${esc(cityOf(apt) || apt.icao)}</b><span>${bits.map(esc).join(" · ")}</span>${w.cat ? `<span class="cat ${w.cat}">${w.cat}</span>` : ""}</div>`;
}

// ---------- notices and tips of the airline (va/notices.json) ----------
const day = (ts) => new Date(ts).toISOString().slice(0, 10);
function activeNotices(now) {
  const today = day(now);
  return (S.notices?.notices || []).filter((n) => n.id && (!n.date || n.date <= today) && (!n.until || n.until >= today))
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
}
// a tip for the phase of the flight ("crew info"), else the tip of the day
function tipFor(now, d) {
  const tips = S.notices?.tips || [], ph = d?.phase;
  const forPhase = ph ? tips.filter((x) => (x.phase || []).includes(ph)) : [];
  if (forPhase.length) return [t("Crew info"), loc(forPhase[Math.floor(now / 6e5) % forPhase.length])];
  const daily = tips.filter((x) => !x.phase);
  return daily.length ? [t("Tip of the day"), loc(daily[Math.floor(now / 864e5) % daily.length])] : ["", ""];
}
function noticesCard(now, d) {
  const list = activeNotices(now).slice(0, 3), read = store.get("asl.noticesRead", []);
  const [tipLbl, tip] = tipFor(now, d);
  const fmt = new Intl.DateTimeFormat(LOCALE(), { day: "numeric", month: "short", timeZone: "UTC" });
  return `<div class="hb-card"><div class="lbl">Air Serbia Virtual · ${t("Notices")}</div>
    ${list.length ? list.map((n) => `<button class="hb-row" data-notice="${esc(n.id)}">${read.includes(n.id) ? "" : `<i class="dot"></i>`}<b>${esc(loc(n.title))}</b><span class="dim">${n.date ? esc(fmt.format(new Date(n.date))) : ""}</span></button>`).join("")
      : `<div class="dim hb-empty">${t("No notices right now.")}</div>`}
    ${tip ? `<div class="hb-tip"><div class="lbl">${esc(tipLbl)}</div>${esc(tip)}</div>` : ""}</div>`;
}
export function openNotice(id) {
  const n = activeNotices(Date.now()).find((x) => x.id === id) || (S.notices?.notices || []).find((x) => x.id === id);
  if (!n) return;
  store.set("asl.noticesRead", [...new Set([...store.get("asl.noticesRead", []), id])].slice(-50));
  sheet(`<div class="lbl">${t("Notices")}${n.date ? " · " + esc(n.date) : ""}</div><h2 style="margin:4px 0 10px">${esc(loc(n.title))}</h2>
    <p style="white-space:pre-line;font-size:16px;line-height:1.5;margin:0 0 16px">${esc(loc(n.text))}</p><button class="btn pri" data-close>${t("Close")}</button>`);
}

// ---------- coming VATSIM events: ours first (Serbia, the airports of this flight), then the soonest ----------
function eventsCard(o, now) {
  const mine = new Set([o?.dep?.icao, o?.dest?.icao].filter(Boolean));
  const score = (e) => (e.airports || []).some((a) => mine.has(a)) ? 0 : (e.airports || []).some((a) => a.startsWith("LY")) ? 1 : 2;
  const list = (S.vatEvents || []).filter((e) => Date.parse(e.end) > now)
    .sort((a, b) => score(a) - score(b) || Date.parse(a.start) - Date.parse(b.start)).slice(0, 4)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const dd = new Intl.DateTimeFormat(LOCALE(), { day: "2-digit", timeZone: "UTC" }), mm = new Intl.DateTimeFormat(LOCALE(), { month: "short", timeZone: "UTC" });
  const row = (e) => {
    const s = Date.parse(e.start), live = s <= now;
    return `<a class="hb-ev" href="${esc(e.link || "https://my.vatsim.net/events")}" target="_blank" rel="noopener"><div class="d"><b>${dd.format(s)}</b><span>${esc(mm.format(s))}</span></div>
      <div class="n"><b>${esc(e.name)}</b><span class="dim">${live ? `<span class="live-dot"></span>${t("Now on")} · ` : ""}${hhmmz(s).slice(0, 5)}–${hhmmz(Date.parse(e.end))}${(e.airports || []).slice(0, 3).map((a) => ` <span class="apt${mine.has(a) ? " mine" : ""}">${esc(a)}</span>`).join("")}</span></div></a>`;
  };
  return `<div class="hb-card"><div class="lbl">VATSIM · ${t("Network events")}</div>
    ${list.length ? list.map(row).join("") : `<div class="dim hb-empty">${t("No events loaded yet.")}</div>`}</div>`;
}
export { liveHtml };
