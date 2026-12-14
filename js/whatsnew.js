// "What's new": release notes, newest first. Shown once in the pad after an update (main.js) and used for the
// update graphic for Discord (tools/whatsnew-card.html → node tools/whatsnew-card.mjs).
// New release: add an entry at the top, write the texts in English inside t() and add SR and DE in i18n-dict.js.
// Only list what the pad really does.
import { t, LOCALE } from "./i18n.js";
import { esc } from "./util.js";
import { APP_ICONS } from "./icons.js";

export const releases = () => [
  { v: "3.0.0", date: "2026-12-14", groups: [
    { icon: "fly", name: "ASL Fly", items: [
      t("Landing report with the simulator bridge: rate of descent, G load and bounces, the runway, how far past the threshold and how far from the centreline – also in the logbook"),
      t("Fuel on board live from the simulator: fuel checks fill in by themselves about every hour, the expected landing fuel follows the real tank"),
      t("Performance: SimBrief gives runway lengths and distances in feet – the pad now shows them correctly in metres, with the accelerate-stop distance"),
    ] },
    { icon: "ops", name: "ASL Ops", items: [
      t("Your rotation: the booked legs of the day from the dashboard one after the other, flown legs ticked, the next one planned in SimBrief with one tap"),
      t("After on-block the pad tells you the next leg of your rotation"),
    ] },
    { icon: "airport", name: "Airport", items: [
      t("Ground maps and taxi routes for 16 more airports: the most flown destinations, from Podgorica and Tivat to Vienna, Paris, Zurich and Istanbul"),
    ] },
    { icon: "settings", name: "Settings", items: [
      t("Notifications when the pad is closed: slot changes, a reminder before off-block and new notices of the airline (once the airline's server is switched on)"),
    ] },
  ] },
  { v: "2.9.0", date: "2026-11-30", groups: [
    { icon: "fly", name: "ASL Fly", items: [
      t("Map: where turbulence is likely and the seatbelt signs should be on – coloured on the route, with a seatbelt mark and the reason"),
      t("From SimBrief's winds by level (wind shear, jet stream) and the SIGMETs on the route; also in the vertical profile"),
      t("Enroute: list of the areas with fixes and times, and a To do card a few minutes before"),
    ] },
  ] },
  { v: "2.8.0", date: "2026-11-30", groups: [
    { icon: "clock", name: "Lock screen", items: [
      t("A tall, narrow clock with the weather, sunrise and sunset where you are and your next duty"),
      t("Rings for the battery, VATSIM and the Crew Desk (preflight list and unread messages)"),
    ] },
    { icon: "store", name: "Home screen", items: [
      t("Search: pull down on the apps or tap Search – flights of the timetable, airports, aircraft, apps and airlines, even as “asl”"),
      t("Hold an app to arrange the home screen: drag it to another place or onto a page dot, with Undo and Redo"),
    ] },
    { icon: "ops", name: "ASL Ops", items: [
      t("Crew Desk: swipe a message right to mark it read or unread, left to delete it"),
      t("Reminder when the off-block time is missing, and “Off block now” in ASL Fly → Times"),
    ] },
    { icon: "fly", name: "ASL Fly", items: [
      t("New Enroute tab: the wind by flight level along the route, with the average component per level"),
      t("Transition altitude and level at departure and destination from the SimBrief flight plan"),
    ] },
  ] },
  { v: "2.7.1", date: "2026-11-27", groups: [
    { icon: "ops", name: "ASL Ops", items: [
      t("Only real aircraft: registrations come only from the fleet of Air Serbia Virtual – in booking, SimBrief, the logbook and SimBrief airframes"),
      t("A flight plan with a registration outside the fleet is pointed out in To do"),
    ] },
  ] },
  { v: "2.7.0", date: "2026-11-27", groups: [
    { icon: "ops", name: "ASL Ops", items: [
      t("Timetable: every flight of Air Serbia Virtual – departures and arrivals per airport and day, with flight number, callsign, times, aircraft and gate"),
      t("Fleet: all 33 aircraft of the airline with registration, grouped by type"),
    ] },
    { icon: "pad", name: "ASL Pad", items: [
      t("Suggestions and booking now use the real timetable: flight number, callsign, departure time and aircraft are filled in"),
    ] },
  ] },
  { v: "2.6.1", date: "2026-11-24", groups: [
    { icon: "settings", name: "ASL Pad", items: [
      t("Sign in with your Air Serbia Virtual account (vAMSYS) again: the VATSIM ID in vAMSYS links your dashboard profile and bookings"),
      t("Logbook: your flights flown with Air Serbia Virtual in vAMSYS (PIREPs) come in by themselves, marked vAMSYS"),
    ] },
  ] },
  { v: "2.6.0", date: "2026-11-23", groups: [
    { icon: "fly", name: "ASL Fly", items: [
      t("No VATSIM ATIS online? ASL Fly shows the airport's real ATIS (US airports) – otherwise the runway from the real METAR wind"),
    ] },
    { icon: "settings", name: "ASL Pad", items: [
      t("Your Air Serbia Virtual account (VATSIM CID + PIN) replaces vAMSYS everywhere: crew card, roster, calendar and your booking on the home screen"),
      t("The Hoppie logon code no longer makes the browser offer to save a password"),
      t("No PIN any more: a swipe on the lock screen opens the pad"),
      t("Sounds on the iPad: now also in silent mode and after the iPad was locked"),
      t("TOBT changeable in the pad (VDGS tab): −15/−5/+5/+15 or an exact time; where VATSIM CDM runs, the pad shows if the VATSIM VDGS still has another TOBT"),
      t("Overview: the radio strip in two halves – the frequency now and the next frequency change"),
      t("US airports: the CTAF of each airport next to UNICOM when no controller is online"),
    ] },
  ] },
  { v: "2.5.0", date: "2026-11-23", groups: [
    { icon: "settings", name: "ASL Pad", items: [
      t("The screen stays on while the pad is open (iPad from iOS 16.4)"),
      t("Sounds: the ATC message chime for CPDLC, a chime for a new ATIS and beeps when TSAT, CTOT or off-block time change"),
    ] },
  ] },
  { v: "2.4.0", date: "2026-11-23", groups: [
    { icon: "checklist", name: "ASL Pad", items: [
      t("Checklist and Landing: the A320 normal checklist of Air Serbia Virtual and its Embraer landing data, kept by the airline per aircraft type"),
      t("Wind component calculator for every aircraft type, with the destination's METAR and runways filled in"),
      t("Sign in with your Air Serbia Virtual account (VATSIM CID and PIN): SimBrief, Hoppie and your bookings come from the dashboard"),
      t("Only Air Serbia flight plans: the pad loads SimBrief plans with an ASL callsign"),
    ] },
  ] },
  { v: "2.3.0", date: "2026-11-22", groups: [
    { icon: "turnaround", name: "ASL Pad", items: [
      t("Turnaround (GSX) and Fenix EFB: with the VDGS bridge on the simulator PC the pad shows every GSX service live and calls it with one tap"),
      t("Open the pad from the bridge (…:8770/pad/): live fuel, weight, parking brake and a SIM light in the status bar"),
    ] },
  ] },
  { v: "2.2.0", date: "2026-11-22", groups: [
    { icon: "pad", name: "ASL Pad", items: [
      t("Mail, Messages, Academy, News, Photos, Scenery, Reference and Browser – eight new apps on their own home page and in the App Store"),
      t("News: flight-sim headlines from five public sites every hour, each with its source"),
      t("Academy: courses with questions and a Serbian course for the crew, with badges"),
      t("The dock on the home screen is always fully visible"),
    ] },
  ] },
  { v: "2.1.0", date: "2026-11-22", groups: [
    { icon: "pad", name: "ASL Pad", items: [
      t("On a computer the pad now lies as a tablet on a desk: frame, lock button on the top edge, brightness buttons on the side and your crew card next to it"),
      t("Status bar with network and battery, like on a real tablet"),
      t("Settings → Device frame: Auto, On or Off. On tablets, phones and as an installed app the pad stays full screen"),
    ] },
  ] },
  { v: "2.0.2", date: "2026-11-21", groups: [
    { icon: "fly", name: "ASL Fly", items: [
      t("VDGS: TOBT, TSAT, TTOT, CTOT and taxi time from VATSIM (vIFF CDM) wherever VATSIM has them, as at Frankfurt and Heathrow – everything else from SimBrief"),
      t("Frankfurt: the VDGS reminds you to set a TOBT and opens the VATSIM VDGS to set it"),
    ] },
  ] },
  { v: "2.0.1", date: "2026-11-21", groups: [
    { icon: "fly", name: "ASL Fly", items: [
      t("New VDGS tab: your stand, the slot from vIFF CDM with a countdown to the start-up window, runway, SID and which frequency to call now and next"),
      t("The overview shows the slot in one line"),
    ] },
    { icon: "pad", name: "ASL Pad", items: [
      t("Maps work again: OpenStreetMap instead of the map provider that now asks for a key"),
      t("Weather: the TAFs of all Air Serbia destinations"),
    ] },
  ] },
  { v: "2.0", date: "2026-11-20", groups: [
    { icon: "pad", name: "ASL Pad", items: [
      t("Home screen with three pages – Operations, Network & weather, Tools & device – plus weather and calendar widgets"),
      t("App Store: install and remove apps; Control Center and Notification Center from the top edge"),
    ] },
    { icon: "ops", name: "ASL Ops", items: [
      t("Crew Desk: inbox, preflight list, weather and the NOTAMs from your OFP; flight report with the actual times"),
    ] },
    { icon: "fly", name: "ASL Fly", items: [
      t("Runways: head, tail and cross wind for every runway from the live METAR"),
      t("Logbook: every new flight with its altitude profile"),
    ] },
    { icon: "radar", name: t("New apps"), items: [
      t("VATSIM Radar and IVAO Radar, Weather for every Air Serbia destination, Calendar, Clock, Calculator, Kneeboard and Manuals"),
    ] },
  ] },
  { v: "1.8", date: "2026-11-20", groups: [
    { icon: "fly", name: "ASL Fly", items: [
      t("Radio & ACARS: the frequency now and the next one with the time to the change, all the way to the stand"),
      t("ACARS and CPDLC over Hoppie: request a PDC, METAR, TAF and ATIS, send telex, log on to CPDLC and answer WILCO or UNABLE"),
      t("Slot status from vIFF CDM with the start-up window, and reminders for frequency changes and new messages"),
    ] },
    { icon: "cabin", name: "Cabin", items: [
      t("New app for the passengers: flight map, destination with local time and weather, connecting flights and arrivals"),
    ] },
    { icon: "pad", name: "ASL Pad", items: [
      t("The old VDGS app is gone – everything from it now lives in ASL Fly and Cabin"),
    ] },
  ] },
  { v: "1.7.2", date: "2026-11-17", groups: [
    { icon: "fly", name: "ASL Fly", items: [
      t("Flight map: countries, coasts and borders from Natural Earth even when the map tiles do not load"),
    ] },
  ] },
  { v: "1.7.1", date: "2026-11-15", groups: [
    { icon: "ops", name: "ASL Ops", items: [
      t("Suggestions and bookings only on the Air Serbia network – with the new routes of 2026, seasonal routes in their season and the flights from Niš"),
    ] },
  ] },
  { v: "1.7", date: "2026-11-15", groups: [
    { icon: "pad", name: "ASL Pad", items: [
      t("Suggested for you: a flight from our route network – new routes, events at the destination, your most flown type"),
      t("A free callsign on VATSIM and when you are back in Belgrade"),
      t("Sort the cards of the home screen, not only hide them"),
    ] },
    { icon: "ops", name: "ASL Ops", items: [
      t("Book a flight in four steps: flight, aircraft and time, SimBrief plan, prefile on VATSIM"),
      t("Plan card: weather at both ends, stands, fuel from taxi to extra, ZFW, TOW and LDW"),
      t("Change the block fuel with + and − and see the minutes you land with"),
    ] },
  ] },
  { v: "1.6.2", date: "2026-11-11", groups: [
    { icon: "airport", name: "Airport", items: [
      t("Ground map: each stand once, names when you zoom in, your stand highlighted"),
      t("On small screens the route panel folds away with one tap"),
    ] },
  ] },
  { v: "1.6.1", date: "2026-11-11", groups: [
    { icon: "airport", name: "Airport", items: [
      t("LYBE: docking guidance system per stand, RNAV arrivals, transponder and TCAS, lost communication after departure and in a missed approach"),
      t("LYBE: early morning full-length rule for TISAK 4Z and landing distance beyond the glide slope"),
    ] },
  ] },
  { v: "1.6", date: "2026-11-11", groups: [
    { icon: "fly", name: "ASL Fly", items: [
      t("Map: measure distance and course between two points"),
      t("Map: range rings of 25, 50, 100 and 200 NM around your aircraft"),
      t("Direct to any fix ahead: course, distance, time and how much shorter"),
      t("SIGMETs on the map, and those on your route in the weather"),
      t("Cold temperature correction of altitudes at 0 °C and below (ICAO)"),
    ] },
    { icon: "airport", name: "Airport", items: [
      t("LYBE briefing from the official AIP: noise abatement, rapid exits, de-icing, VFR and all frequencies"),
    ] },
  ] },
  { v: "1.5", date: "2026-11-11", groups: [
    { icon: "airport", name: "Airport", items: [
      t("New app: ground map of Belgrade, Niš and Kraljevo with runways, taxiway names, stands and holding positions"),
      t("Taxi route from your stand to the runway, or from your exit to the stand, with the points to hold short"),
      t("Other aircraft on the ground from VATSIM – ours in red"),
      t("LYBE briefing: frequencies, runways, intersection take-offs, exits, low visibility, taxiing, parking, hot spots, lost communication"),
      t("Stands with maximum wingspan, docking guidance, and whether your aircraft fits and the stand is free"),
    ] },
    { icon: "pad", name: "ASL Pad", items: [
      t("Countdown to your TOBT as soon as vIFF CDM has one"),
    ] },
  ] },
  { v: "1.4", date: "2026-11-11", groups: [
    { icon: "pad", name: "ASL Pad", items: [
      t("Career: your rank and progress to the next one, with a letter when you are promoted"),
      t("Crew info: tips that match the phase of your flight"),
      t("Choose which cards the home screen shows"),
      t("Wallpaper “Sky where you are”: follows the time of day and the weather"),
      t("Your stand next to the departure countdown"),
    ] },
    { icon: "downloads", name: "Downloads", items: [
      t("New app: ACARS, Crew Lounge, liveries, SimBrief and VATSIM in one place"),
      t("Every update of the pad, with all changes"),
      t("The airline keeps the links up to date itself"),
    ] },
    { icon: "log", name: "Logbook", items: [
      t("Your career with block time and flights"),
    ] },
  ] },
  { v: "1.3", date: "2026-11-11", groups: [
    { icon: "pad", name: "ASL Pad", items: [
      t("Notices from the Air Serbia Virtual staff on the home screen"),
      t("Tip of the day for the crew"),
      t("Coming VATSIM events – ours in Serbia and on your route first"),
      t("Weather where you are: at departure until take-off, then at destination"),
      t("Countdown to your departure"),
    ] },
    { icon: "log", name: "Logbook", items: [
      t("Your flying: the last twelve months at a glance"),
      t("Block time and flights for every month"),
    ] },
  ] },
  { v: "1.2", date: "2026-11-11", groups: [
    { icon: "pad", name: "ASL Pad", items: [
      t("Lock screen with your flight live: route, next fix, flight level, fuel and miles to go"),
      t("Your own wallpaper: six skies or a photo from your iPad"),
      t("The app logo at the top left takes you back home"),
      t("In Serbian, English and German"),
      t("Updates are there the moment you open the pad"),
    ] },
    { icon: "fly", name: "ASL Fly", items: [
      t("Overview with weather, runway, phase, next fix and ETA"),
      t("Flight plan with ETA and ATA for every fix"),
      t("METAR, TAF and ATIS for all airports of your flight"),
      t("Fuel checks against the plan, about every hour"),
      t("V-speeds and landing distances from the SimBrief runway analysis"),
    ] },
    { icon: "ops", name: "ASL Ops", items: [
      t("Duty strip with report time, STD, STA and block time"),
      t("vIFF CDM: TOBT, TSAT, TTOT and CTOT"),
      t("Stand forecast for departure and arrival"),
      t("Frequencies of the controllers online"),
      t("Fleet: SimBrief airframes YU-APA to YU-APE and your own aircraft"),
    ] },
    { icon: "log", name: "Logbook", items: [
      t("Every flight is logged by itself at on-block"),
      t("Statistics and a route map for every flight"),
      t("Add flights by hand"),
      t("CSV export, backup and import"),
    ] },
  ] },
];
export const latest = () => releases()[0];
// texts of the update graphic
export const cardTexts = () => ({ title: t("What's new"), live: t("All live now."), open: t("Open the pad on your iPad and fly."), sub: t("Crew pad for Air Serbia Virtual") });

export function relDate(r) {
  try { return new Intl.DateTimeFormat(LOCALE(), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(r.date)); } catch { return r.date; }
}
export const groupIcon = (g, base = "") => g.icon === "pad" ? `<img src="${base}icons/icon.svg" alt="">` : APP_ICONS[g.icon] || "";

// the cards of one release (used in the pad and in the graphic)
export function groupsHtml(r, base = "") {
  return r.groups.map((g) => `<div class="wn-card"><div class="wn-h"><span class="wn-ic">${groupIcon(g, base)}</span><b>${esc(t(g.name))}</b></div>
    <ul>${g.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`).join("");
}
