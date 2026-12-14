// Web Push for the ASL Pad: notifications on the iPad while the pad is closed (iPadOS 16.4+, pad added to the home screen).
// The pad subscribes (POST /push/subscribe) and tells the server which flight to watch (POST /push/watch). Every two minutes
// the cron trigger looks at the watched flights and at the airline's notices and sends:
//   * slot changes from vIFF CDM (TSAT, CTOT, TOBT) before off-block,
//   * a reminder 30 minutes before the planned off-block,
//   * new notices of the airline (va/notices.json).
// Standards: RFC 8030 (push), RFC 8291 (message encryption, aes128gcm), RFC 8292 (VAPID). Only WebCrypto, no libraries.
// Secrets: VAPID_PUBLIC (base64url, 65 bytes) and VAPID_PRIVATE (base64url, 32 bytes) – make them with tools/vapid-keys.mjs.
// KV (binding PAD): "push:<cid>" = { subs: [...], lang, prefs, watch, last }, "push:index" = { <cid>: watch-until (ms) }, "push:notices" = [ids].

const VIFF = "https://viff-system.network/ifps/callsign?callsign=";
const NOTICES = "https://sbelic95.github.io/asl-pad/va/notices.json";
const SUBJECT = "https://sbelic95.github.io/asl-pad/";

// ---------- texts (the language the pad uses) ----------
const TX = {
  en: { tsat: "TSAT {t}", tsatNew: "New TSAT for {cs}: {t} (was {o}). Start-up from {w}.", ctot: "Slot (CTOT) {t}", ctotNew: "{cs} has a slot: take-off at {t}{why}.",
    ctotGone: "The slot of {cs} is gone – no CTOT any more.", tobt: "TOBT {t}", tobtNew: "The TOBT of {cs} is now {t}.",
    remind: "Off block in 30 min", remindText: "{cs} {dep} → {arr}, off block {t}. Time for the briefing.", test: "ASL Pad", testText: "Notifications work. You will hear from the pad here even when it is closed." },
  sr: { tsat: "TSAT {t}", tsatNew: "Novi TSAT za {cs}: {t} (bio {o}). Start-up od {w}.", ctot: "Slot (CTOT) {t}", ctotNew: "{cs} ima slot: poletanje u {t}{why}.",
    ctotGone: "Slot za {cs} je ukinut – više nema CTOT-a.", tobt: "TOBT {t}", tobtNew: "TOBT za {cs} je sada {t}.",
    remind: "Off-block za 30 min", remindText: "{cs} {dep} → {arr}, off-block {t}. Vreme za brifing.", test: "ASL Pad", testText: "Obaveštenja rade. Pad će ti se javljati ovde i kad je zatvoren." },
  de: { tsat: "TSAT {t}", tsatNew: "Neue TSAT für {cs}: {t} (vorher {o}). Start-up ab {w}.", ctot: "Slot (CTOT) {t}", ctotNew: "{cs} hat einen Slot: Start um {t}{why}.",
    ctotGone: "Der Slot von {cs} ist weg – keine CTOT mehr.", tobt: "TOBT {t}", tobtNew: "Die TOBT von {cs} ist jetzt {t}.",
    remind: "Off-Block in 30 min", remindText: "{cs} {dep} → {arr}, Off-Block {t}. Zeit fürs Briefing.", test: "ASL Pad", testText: "Mitteilungen funktionieren. Das Pad meldet sich hier auch, wenn es geschlossen ist." },
};
const tx = (lang, k, v = {}) => (TX[lang]?.[k] || TX.en[k]).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? "");
const hm = (s) => { const d = String(s || "").replace(/\D/g, ""); return d.length >= 4 ? d.slice(0, 2) + ":" + d.slice(2, 4) + "z" : ""; };
const minus5 = (s) => { const d = String(s || "").replace(/\D/g, ""); if (d.length < 4) return ""; let m = +d.slice(0, 2) * 60 + +d.slice(2, 4) - 5; m = (m + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0") + "z"; };

// ---------- base64url ----------
const b64u = (buf) => { let s = ""; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = (s) => { const b = atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
const cat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };
const enc = (s) => new TextEncoder().encode(s);

// ---------- VAPID (RFC 8292): an ES256 JWT for the push service ----------
async function vapidKey(env) {
  const pub = unb64u(env.VAPID_PUBLIC);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("VAPID_PUBLIC must be an uncompressed P-256 key (65 bytes)");
  const jwk = { kty: "EC", crv: "P-256", x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), d: env.VAPID_PRIVATE, ext: true };
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}
async function vapidAuth(env, endpoint) {
  const aud = new URL(endpoint).origin, exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const head = b64u(enc(JSON.stringify({ typ: "JWT", alg: "ES256" }))), body = b64u(enc(JSON.stringify({ aud, exp, sub: env.VAPID_SUBJECT || SUBJECT })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await vapidKey(env), enc(head + "." + body)); // raw r||s, as JWS wants it
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${env.VAPID_PUBLIC}`;
}

// ---------- message encryption (RFC 8291, content coding aes128gcm of RFC 8188) ----------
async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}
export async function encrypt(sub, payload, salt = crypto.getRandomValues(new Uint8Array(16)), asKeys = null) {
  const uaPub = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const as = asKeys || await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", as.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  // IKM = HKDF(auth, ecdh, "WebPush: info" || 0 || ua_public || as_public, 32)
  const prkKey = await hmac(auth, ecdh);
  const ikm = await hmac(prkKey, cat(enc("WebPush: info\0"), uaPub, asPub, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(enc(payload), new Uint8Array([2])))); // 2 = last record
  const head = new Uint8Array(21); head.set(salt, 0); new DataView(head.buffer).setUint32(16, 4096); head[20] = 65;
  return cat(head, asPub, ct);
}

// send one message; returns the HTTP status (404/410 = the subscription is gone)
export async function send(env, sub, msg, fetchFn = fetch) {
  const body = await encrypt(sub, JSON.stringify(msg));
  const r = await fetchFn(sub.endpoint, { method: "POST", body, headers: { Authorization: await vapidAuth(env, sub.endpoint), "Content-Encoding": "aes128gcm",
    "Content-Type": "application/octet-stream", TTL: String(msg.ttl || 1800), Urgency: msg.urgent ? "high" : "normal", ...(msg.topic ? { Topic: msg.topic } : {}) } });
  return r.status;
}
// to every device of a pilot; drops subscriptions the push service no longer knows
async function sendAll(env, rec, msg, fetchFn) {
  const keep = [];
  for (const s of rec.subs || []) {
    let st = 0; try { st = await send(env, s, msg, fetchFn); } catch { st = 0; }
    if (st !== 404 && st !== 410) keep.push(s);
  }
  const gone = keep.length !== (rec.subs || []).length; rec.subs = keep;
  return gone;
}

// ---------- HTTP part (called from worker.js after the sign-in check) ----------
export async function pushApi(req, env, pilot, path, json) {
  const key = "push:" + pilot, rec = (await env.PAD.get(key, "json")) || { subs: [], lang: "en", prefs: { slot: true, offblock: true, notices: true } };
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const save = () => env.PAD.put(key, JSON.stringify(rec));
  if (path === "/push/subscribe") {
    const s = body.sub;
    if (!/^https:\/\//.test(s?.endpoint || "") || !s?.keys?.p256dh || !s?.keys?.auth) return json({ error: "bad subscription" }, 400);
    rec.subs = [...(rec.subs || []).filter((x) => x.endpoint !== s.endpoint), { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }].slice(-4);
    if (["en", "sr", "de"].includes(body.lang)) rec.lang = body.lang;
    if (body.prefs) rec.prefs = { slot: body.prefs.slot !== false, offblock: body.prefs.offblock !== false, notices: body.prefs.notices !== false };
    await save(); await index(env, pilot, rec);
    return json({ ok: true });
  }
  if (path === "/push/unsubscribe") {
    rec.subs = (rec.subs || []).filter((x) => x.endpoint !== body.endpoint);
    await save(); await index(env, pilot, rec);
    return json({ ok: true });
  }
  if (path === "/push/watch") { // the flight the pad has loaded: { cs, dep, arr, out (ms) } or {} for none
    const w = /^ASL[A-Z0-9]{1,5}$/.test(body.cs || "") && Number.isFinite(body.out) ? { cs: body.cs, dep: String(body.dep || "").slice(0, 4), arr: String(body.arr || "").slice(0, 4), out: body.out } : null;
    if (JSON.stringify(w) === JSON.stringify(rec.watch || null)) return json({ ok: true, same: true }); // no write: KV writes are counted
    rec.watch = w; rec.last = {};
    if (["en", "sr", "de"].includes(body.lang)) rec.lang = body.lang;
    await save(); await index(env, pilot, rec);
    return json({ ok: true });
  }
  if (path === "/push/test") {
    if (!(rec.subs || []).length) return json({ error: "no subscription" }, 404);
    const gone = await sendAll(env, rec, { title: tx(rec.lang, "test"), body: tx(rec.lang, "testText"), tag: "test", app: "settings" });
    if (gone) await save();
    return json({ ok: true, devices: rec.subs.length });
  }
  return json({ error: "not found" }, 404);
}
// index of pilots with devices: cid → until when a flight is watched (0 = only notices)
async function index(env, pilot, rec) {
  const ix = (await env.PAD.get("push:index", "json")) || {};
  if (!(rec.subs || []).length) delete ix[pilot];
  else ix[pilot] = rec.watch ? rec.watch.out + 3 * 3600e3 : 0;
  await env.PAD.put("push:index", JSON.stringify(ix));
}

// ---------- cron: every 2 minutes ----------
export async function pushTick(env, now = Date.now(), fetchFn = fetch) {
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return { off: true };
  const ix = (await env.PAD.get("push:index", "json")) || {};
  const sent = [];
  // 1) watched flights: slot changes and the off-block reminder
  for (const [cid, until] of Object.entries(ix)) {
    if (!until || until < now) continue;
    const rec = await env.PAD.get("push:" + cid, "json"); const w = rec?.watch; if (!w || !(rec.subs || []).length) continue;
    const L = rec.lang, last = rec.last || {}, msgs = [];
    let changed = false;
    if (rec.prefs?.offblock !== false && !last.remind && w.out - now <= 30 * 60e3 && w.out - now > 10 * 60e3) {
      msgs.push({ title: tx(L, "remind"), body: tx(L, "remindText", { cs: w.cs, dep: w.dep, arr: w.arr, t: new Date(w.out).toISOString().slice(11, 16) + "z" }), tag: "offblock-" + w.cs, app: "ops" });
      last.remind = true; changed = true;
    }
    if (rec.prefs?.slot !== false && w.out - now < 4 * 3600e3 && now < w.out + 90 * 60e3) {
      let r = null; try { const x = await fetchFn(VIFF + encodeURIComponent(w.cs), { headers: { accept: "application/json" } }); if (x.ok) r = await x.json(); } catch {}
      if (r && r.callsign && (!r.departure || r.departure === w.dep) && !r.atot && !r.aobt) {
        const c = r.cdmData || {}, now3 = { tsat: c.tsat || "", ctot: c.ctot || r.ctot || "", tobt: c.tobt || r.tobt || "" };
        const seen = last.cdm || null;
        if (seen) {
          if (now3.tsat && now3.tsat !== seen.tsat) msgs.push({ title: tx(L, "tsat", { t: hm(now3.tsat) }), body: tx(L, "tsatNew", { cs: w.cs, t: hm(now3.tsat), o: hm(seen.tsat) || "—", w: minus5(now3.tsat) }), tag: "tsat-" + w.cs, app: "fly", tab: "vdgs", urgent: true });
          if (now3.ctot !== seen.ctot) msgs.push(now3.ctot ? { title: tx(L, "ctot", { t: hm(now3.ctot) }), body: tx(L, "ctotNew", { cs: w.cs, t: hm(now3.ctot), why: c.reason ? " (" + String(c.reason).slice(0, 40) + ")" : "" }), tag: "ctot-" + w.cs, app: "fly", tab: "vdgs", urgent: true }
            : { title: "CTOT", body: tx(L, "ctotGone", { cs: w.cs }), tag: "ctot-" + w.cs, app: "fly", tab: "vdgs" });
          if (now3.tobt && now3.tobt !== seen.tobt && !now3.tsat) msgs.push({ title: tx(L, "tobt", { t: hm(now3.tobt) }), body: tx(L, "tobtNew", { cs: w.cs, t: hm(now3.tobt) }), tag: "tobt-" + w.cs, app: "fly", tab: "vdgs" });
        }
        if (JSON.stringify(seen) !== JSON.stringify(now3)) { last.cdm = now3; changed = true; } // first reading: remember only
      }
    }
    let gone = false;
    for (const m of msgs) { gone = (await sendAll(env, rec, m, fetchFn)) || gone; sent.push(cid + ":" + m.tag); }
    if (changed || gone) { rec.last = last; await env.PAD.put("push:" + cid, JSON.stringify(rec)); }
  }
  // 2) new notices of the airline, every 10 minutes is enough
  if (Math.floor(now / 60e3) % 10 < 2) {
    let list = null; try { const x = await fetchFn(NOTICES + "?_=" + Math.floor(now / 6e5)); if (x.ok) list = (await x.json())?.notices || []; } catch {}
    if (list) {
      const seen = await env.PAD.get("push:notices", "json"), fresh = list.filter((n) => n.id && (!n.until || Date.parse(n.until + "T23:59:59Z") > now));
      if (!seen) await env.PAD.put("push:notices", JSON.stringify(fresh.map((n) => n.id))); // first run: what is there is old news
      else {
        const neu = fresh.filter((n) => !seen.includes(n.id)).slice(0, 2);
        if (neu.length) {
          for (const cid of Object.keys(ix)) {
            const rec = await env.PAD.get("push:" + cid, "json"); if (!rec || rec.prefs?.notices === false || !(rec.subs || []).length) continue;
            let gone = false;
            for (const n of neu) {
              const pick = (o) => (typeof o === "string" ? o : o?.[rec.lang] || o?.en || "");
              gone = (await sendAll(env, rec, { title: pick(n.title), body: pick(n.text).slice(0, 180), tag: "notice-" + n.id, app: "mail", ttl: 86400 }, fetchFn)) || gone;
              sent.push(cid + ":notice-" + n.id);
            }
            if (gone) await env.PAD.put("push:" + cid, JSON.stringify(rec));
          }
          await env.PAD.put("push:notices", JSON.stringify([...seen, ...neu.map((n) => n.id)].slice(-60)));
        }
      }
    }
  }
  return { sent };
}
