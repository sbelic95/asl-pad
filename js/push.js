// Notifications while the pad is closed (Web Push through the ASL Pad server, server/push.js).
// Needs: the server (url in va/server.json, VAPID keys set there), the Air Serbia Virtual account and – on the iPad –
// iPadOS 16.4 or newer with the pad added to the home screen. The server then sends slot changes (vIFF CDM),
// a reminder 30 min before off-block and new notices of the airline. The pad tells it which flight is loaded.
import { S, settings, saveSettings, onChange } from "./data.js";
import { store, getJSON } from "./util.js";
import { ACC, signedIn } from "./account.js";
import { getLang } from "./i18n.js";

export const PUSH = { url: null, key: "", state: "", err: "" }; // state: "" unknown, off, on, unsupported, needsHome, noServer, denied
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ios = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const b64 = (s) => { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };

async function server() {
  if (PUSH.url == null) { try { PUSH.url = ((await getJSON("va/server.json", 15000)).url || "").replace(/\/$/, ""); } catch { PUSH.url = ""; } }
  return PUSH.url;
}
async function post(path, body) {
  const r = await fetch((await server()) + path, { method: "POST", headers: { Authorization: "Bearer " + ACC.token, "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "server " + r.status);
  return d;
}
async function registration() { return "serviceWorker" in navigator ? navigator.serviceWorker.getRegistration() : null; }

// what the settings row shows
export async function pushStatus() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) PUSH.state = ios() && !standalone() ? "needsHome" : "unsupported";
  else if (!(await server())) PUSH.state = "noServer";
  else if (Notification.permission === "denied") PUSH.state = "denied";
  else { const reg = await registration(), sub = await reg?.pushManager.getSubscription(); PUSH.state = sub && settings.push ? "on" : "off"; }
  return PUSH.state;
}

export async function pushOn() {
  PUSH.err = "";
  try {
    if (!signedIn()) throw new Error("signin");
    const url = await server(); if (!url) throw new Error("noServer");
    if ((await Notification.requestPermission()) !== "granted") throw new Error("denied");
    if (!PUSH.key) PUSH.key = (await getJSON(url + "/push/key", 15000)).key || "";
    if (!PUSH.key) throw new Error("noServer");
    const reg = (await registration()) || (await navigator.serviceWorker.register("sw.js"));
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(PUSH.key) });
    await post("/push/subscribe", { sub: sub.toJSON(), lang: getLang(), prefs: { slot: true, offblock: true, notices: true } });
    saveSettings({ push: true }); store.del("asl.push.watch");
    await watchFlight();
  } catch (e) { PUSH.err = e.message; }
  await pushStatus();
}
export async function pushOff() {
  try {
    const sub = await (await registration())?.pushManager.getSubscription();
    if (sub) { await post("/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
  } catch {}
  saveSettings({ push: false }); await pushStatus();
}
export const pushTest = () => post("/push/test");

// tell the server which flight to watch (only when it changed: the server counts its writes)
async function watchFlight() {
  if (!settings.push || !signedIn() || settings.demo) return;
  const o = S.ofp, w = o && !S.st?.offBlock && o.times.out ? { cs: o.callsign, dep: o.dep.icao, arr: o.dest.icao, out: o.times.out } : {};
  const k = JSON.stringify(w) + getLang();
  if (store.get("asl.push.watch", "") === k) return;
  try { await post("/push/watch", { ...w, lang: getLang() }); store.set("asl.push.watch", k); } catch {}
}
export function startPush() {
  let t = null;
  onChange(() => { clearTimeout(t); t = setTimeout(watchFlight, 3000); });
  setTimeout(() => pushStatus(), 2000);
}
