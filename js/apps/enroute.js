// ASL Fly → Enroute: transition altitude and level at departure and destination, and the wind by flight level along
// the route. Everything comes from the SimBrief OFP (detailed navlog: wind_data per fix) – the pad computes only the
// wind component along the track from those numbers, no performance.
import { t, nf } from "../i18n.js";
import { esc, bearing, distNm, hhmmz } from "../util.js";
import { cityOf } from "../tz.js";
import { turbAreas, TURB_COL, TURB_NAME } from "../turb.js";

const fl = (ft) => "FL" + String(Math.round(ft / 100)).padStart(3, "0");
// SimBrief gives the transition level in feet (e.g. 7000); a small number is already a flight level
const tlOf = (v) => (v == null ? null : v < 1000 ? v * 100 : v);
const comp = (dir, spd, trk) => -spd * Math.cos(((dir - trk) * Math.PI) / 180); // + tailwind, − headwind

function transCard(o) {
  const side = (lbl, a) => {
    const ta = a.transAlt, tl = tlOf(a.transLevel);
    return `<div class="er-tr"><div class="lbl">${t(lbl)}</div><b class="er-apt">${esc(a.icao)}</b><span class="dim">${esc(cityOf(a) || "")}</span>
      <div class="er-tv"><div><span class="lbl">${t("Transition altitude")}</span><b class="num">${ta ? nf(ta) + " ft" : "—"}</b></div>
      <div><span class="lbl">${t("Transition level")}</span><b class="num">${tl ? fl(tl) : "—"}</b></div></div></div>`;
  };
  return `<div class="card"><div class="er-trs">${side("Departure", o.dep)}${side("Destination", o.dest)}</div>
    <p class="dim er-note">${t("From the SimBrief flight plan. Where the transition level changes with the QNH, ATC or the ATIS gives the one that counts.")}</p></div>`;
}

// where the seatbelt signs should be on: turbulence areas from the winds and SIGMETs, take-off and landing
export function turbCard(o) {
  const list = turbAreas(o);
  const row = (a) => `<div class="tb-row"><i style="background:${TURB_COL[a.lvl]}"></i><div><b>${esc(a.fromFix)} → ${esc(a.toFix)}</b> <span class="dim">${nf(Math.round(a.nm))} NM${a.at ? ` · ${hhmmz(a.at)}–${hhmmz(a.until)}` : ""}</span>
      <div class="dim tb-why">${a.lvl ? esc(t(TURB_NAME[a.lvl])) + " · " : ""}${a.why.map(esc).join(" · ")}</div></div>${a.lvl >= 1 ? `<span class="tb-belt">${t("Seatbelt on")}</span>` : `<span class="tb-belt off">${t("Seatbelt on")}</span>`}</div>`;
  return `<div class="card"><div class="er-head"><div class="lbl">${t("Turbulence & seatbelt signs")}</div><span class="dim">${t("Estimate from SimBrief winds and SIGMETs – the map shows the same areas")}</span></div>
    ${list.length ? list.map(row).join("") : `<p class="dim">${t("No turbulence expected on the route")}</p>`}
    <p class="dim er-note">${t("Clear-air turbulence is likely where the wind changes fast with height (5 kt per 1000 ft and more) or along the route (40 kt within 150 NM), and near a strong jet stream at the tropopause. Reports from other pilots and ATC always come first.")}</p></div>`;
}

export function enrouteView(o, d) {
  const fx = o.navlog.filter((f) => f.winds?.length);
  if (!fx.length) return transCard(o) + turbCard(o) + `<div class="card"><div class="lbl">${t("Wind by flight level")}</div>
    <p class="dim">${t("This flight plan has no winds by level. In SimBrief, turn on the detailed navlog and plan again.")}</p>${planWinds(o)}</div>`;
  // the levels: every level SimBrief gives from 10,000 ft up, highest first
  const alts = [...new Set(fx.flatMap((f) => f.winds.map((w) => w.alt)))].filter((a) => a >= 10000).sort((a, b) => b - a);
  // average wind component along the track per level, weighted by leg length
  const avg = Object.fromEntries(alts.map((a) => {
    let s = 0, n = 0;
    for (let i = 0; i < fx.length - 1; i++) {
      const w = fx[i].winds.find((x) => x.alt === a); if (!w || !fx[i].pos || !fx[i + 1].pos) continue;
      const len = distNm(fx[i].pos, fx[i + 1].pos); if (!len) continue;
      s += comp(w.dir, w.spd, bearing(fx[i].pos, fx[i + 1].pos)) * len; n += len;
    }
    return [a, n ? Math.round(s / n) : null];
  }));
  const best = alts.reduce((b, a) => (avg[a] != null && (b == null || avg[a] > avg[b]) ? a : b), null);
  // columns: up to 9 fixes spread over the route, the next fix in flight always among them
  const nextId = d?.next?.ident, step = Math.max(1, (fx.length - 1) / 8), cols = [];
  for (let i = 0; i < fx.length; i += step) cols.push(fx[Math.round(i)]);
  if (cols.at(-1) !== fx.at(-1)) cols.push(fx.at(-1));
  const nx = fx.find((f) => f.ident === nextId); if (nx && !cols.includes(nx)) { cols.push(nx); cols.sort((a, b) => a.cumNm - b.cumNm); }
  const near = (f) => alts.reduce((b, a) => (Math.abs(a - f.alt) < Math.abs(b - f.alt) ? a : b), alts[0]);
  const cruise = o.cruise ? near({ alt: o.cruise }) : null;
  const cell = (f, a) => {
    const w = f.winds.find((x) => x.alt === a); if (!w) return `<td class="dim">—</td>`;
    const k = Math.min(1, w.spd / 120);
    return `<td class="er-c${near(f) === a && f.stage !== "CLB" && f.stage !== "DSC" ? " plan" : ""}" style="--k:${k.toFixed(2)}"><i style="transform:rotate(${(w.dir + 180) % 360}deg)">↑</i><b>${String(Math.round(w.dir)).padStart(3, "0")}/${Math.round(w.spd)}</b>${w.oat != null ? `<small>${w.oat > 0 ? "+" : ""}${w.oat}°</small>` : ""}</td>`;
  };
  const rows = alts.map((a) => `<tr class="${a === cruise ? "cruise" : ""}"><td class="er-fl"><b>${fl(a)}</b>${a === cruise ? `<small>${t("planned")}</small>` : ""}</td>
    <td class="er-avg ${avg[a] == null ? "" : avg[a] >= 0 ? "ok" : "warn"}">${avg[a] == null ? "—" : (avg[a] > 0 ? "+" : "") + avg[a] + " kt"}${a === best ? `<small>${avg[a] >= 0 ? t("most tailwind") : t("least headwind")}</small>` : ""}</td>${cols.map((f) => cell(f, a)).join("")}</tr>`).join("");
  return transCard(o) + turbCard(o) + `<div class="card er-wind"><div class="er-head"><div class="lbl">${t("Wind by flight level")}</div>
      <span class="dim">${t("Ø component along the route")}${o.avgWind != null ? ` · ${t("plan")} ${(o.avgWind > 0 ? "+" : "") + o.avgWind} kt` : ""}${o.navlog.find((f) => f.tropo)?.tropo ? ` · ${t("Tropopause")} ${fl(o.navlog.find((f) => f.tropo).tropo)}` : ""}</span></div>
    <div class="er-scroll"><table class="t er-t"><thead><tr><th>${t("Level")}</th><th>Ø</th>${cols.map((f) => `<th class="${f.ident === nextId ? "nx" : ""}">${esc(f.ident)}<small>${nf(Math.round(f.cumNm))} NM</small></th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>
    <p class="dim er-note">${t("Wind direction/speed in kt and temperature from SimBrief. + tailwind, − headwind. The framed cell is the planned level at that point.")}</p></div>`;
}
// without winds by level: the wind at the planned level of each fix
function planWinds(o) {
  const f = o.navlog.filter((x) => x.wind?.[1] != null);
  if (!f.length) return "";
  return `<div class="er-scroll"><table class="t"><thead><tr><th>${t("Fix")}</th><th>${t("Level")}</th><th>${t("Wind")}</th><th>OAT</th></tr></thead><tbody>${f.map((x) => `<tr><td><b>${esc(x.ident)}</b></td><td>${x.alt ? fl(x.alt) : "—"}</td><td>${String(x.wind[0] ?? 0).padStart(3, "0")}/${x.wind[1]}</td><td>${x.oat ?? "—"}°</td></tr>`).join("")}</tbody></table></div>`;
}
