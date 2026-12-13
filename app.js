// If a file is missing or out of date, say so on the page instead of failing silently.
(function () {
  const show = (msg) => {
    let b = document.getElementById("f1-error");
    if (!b) {
      b = document.createElement("div");
      b.id = "f1-error";
      b.setAttribute("role", "alert");
      b.style.cssText = "position:fixed;left:1rem;right:1rem;bottom:1rem;z-index:9999;background:#7a0b07;color:#fff;padding:.8rem 1rem;border-radius:10px;font:500 14px/1.4 system-ui,sans-serif";
      document.body.append(b);
    }
    b.textContent = msg;
  };
  const hint = " Check that index.html, styles.css, data.js and app.js are all the latest versions in the same folder, then hard refresh (Ctrl+Shift+R).";
  window.addEventListener("error", (e) => { if (!document.getElementById("f1-error")) show(`Something broke: ${e.message}.` + hint); });
  if (typeof RACES === "undefined" || !RACES[0] || !RACES[0].t) show("data.js is missing or out of date." + hint);
})();

(() => {
  "use strict";

  const DAY = 864e5;
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const STORE_KEY = "f1_2027_saved";
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, "0");
  const addDays = (d, n) => new Date(d.getTime() + n * DAY);
  const ymd = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function formatRange(a, b) {
    const d = (x) => pad(x.getUTCDate());
    const m = (x) => MONTHS[x.getUTCMonth()];
    return a.getUTCMonth() === b.getUTCMonth()
      ? `${d(a)}–${d(b)} ${m(a)} ${a.getUTCFullYear()}`
      : `${d(a)} ${m(a)} – ${d(b)} ${m(b)} ${a.getUTCFullYear()}`;
  }

  // Derive round numbers and dates once, so data.js stays minimal.
  RACES.forEach((r, i) => {
    r.round = pad(i + 1);
    r.start = new Date(`${r.date}T00:00:00Z`);
    r.last = addDays(r.start, 2);
    r.dates = formatRange(r.start, r.last);
  });

  // Saved races: storage can be blocked or corrupted, so never trust it.
  const loadSaved = () => {
    try {
      const v = JSON.parse(localStorage.getItem(STORE_KEY));
      return Array.isArray(v) ? v : [];
    } catch { return []; }
  };
  const loadTz = () => { try { return localStorage.getItem("f1_2027_tz") === "circuit" ? "circuit" : "local"; } catch { return "local"; } };
  const REMINDERS = [0, 15, 30, 60, 1440];
  const loadRemind = () => { try { const v = localStorage.getItem("f1_2027_remind"); return v !== null && REMINDERS.includes(+v) ? +v : 30; } catch { return 30; } };
  const state = { format: "all", region: "all", search: "", saved: loadSaved(), open: null, tz: loadTz(), remind: loadRemind(), view: "grid" };
  const persist = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(state.saved)); } catch {} };

  const grid = $("grid"), modal = $("modal");
  const byRound = (round) => RACES.find((r) => r.round === round);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const flagImg = (r) => `<img class="flag" src="https://flagcdn.com/w40/${r.cc}.png" alt="" width="26" height="18">`;
  const trackSVG = (r, car) => `<svg class="trk" viewBox="0 0 100 60" aria-hidden="true"><path class="trk-bg" d="${r.trk}"/><path class="trk-line"${car ? ' id="m-path"' : ""} pathLength="1" d="${r.trk}"/>${car && !calm ? '<circle class="car" r="2.4"><animateMotion dur="6s" repeatCount="indefinite"><mpath href="#m-path"/></animateMotion></circle>' : ""}</svg>`;

  function filtered() {
    const q = state.search.trim().toLowerCase();
    return RACES.filter((r) =>
      (state.format === "all" ||
        (state.format === "sprint" && r.sprint) ||
        (state.format === "standard" && !r.sprint) ||
        (state.format === "saved" && state.saved.includes(r.round))) &&
      (state.region === "all" || r.region === state.region) &&
      (!q || `${r.country} ${r.city} ${r.circuit} ${r.dates} ${r.tag}`.toLowerCase().includes(q))
    );
  }

  const cardHTML = (r) => {
    const on = state.saved.includes(r.round);
    return `<article class="card${r.sprint ? " sprint" : ""}${r.round === hl ? " next" : ""}" style="--accent:${r.accent}" data-round="R${r.round}">
      <button class="card-open" type="button" data-open="${r.round}" aria-label="${esc(r.country)} Grand Prix, ${r.dates}. Open details">
        <span><span class="round">R${r.round}</span>${r.sprint ? '<span class="badge">SPRINT</span>' : ""}${r.round === hl ? `<span class="badge now${hlLive ? " live" : ""}">${hlLive ? "LIVE WEEKEND" : "NEXT"}</span>` : ""}</span>
        <span class="head">
          <span class="id"><span class="country">${flagImg(r)}${esc(r.country)}</span><span class="place">${esc(r.city)} · ${esc(r.circuit)}</span></span>
          ${trackSVG(r)}
        </span>
        <span class="when">${r.dates}</span>
        <span class="tag">${esc(r.tag)}</span>
      </button>
      <button class="star" type="button" data-save="${r.round}" aria-pressed="${on}" aria-label="Save ${esc(r.country)} Grand Prix">${on ? "★" : "☆"}</button>
    </article>`;
  };

  let hl = null, hlLive = false;
  function render() {
    const nr = nextRace();
    hl = nr ? nr.round : null;
    hlLive = nr ? isLive(nr) : false;
    const list = filtered();
    grid.innerHTML = list.map(cardHTML).join("");
    grid.hidden = state.view !== "grid" || !list.length;
    $("map-wrap").hidden = state.view !== "map" || !list.length;
    renderMap(list);
    $("empty").hidden = list.length > 0;
    $("heading").textContent = list.length === RACES.length ? `All ${RACES.length} rounds` : `${list.length} of ${RACES.length} rounds`;
    $("n-saved").textContent = state.saved.length;
  }

  // Next race banner
  // Weekend windows run from midnight (circuit time) on day one to midnight after race day.
  const wStart = (r) => (r.wS ??= atLocal(r.start, "0000", r.tz));
  const wEnd = (r) => (r.wE ??= atLocal(addDays(r.last, 1), "0000", r.tz));
  const nextRace = () => RACES.find((r) => wEnd(r) > Date.now());
  const isLive = (r) => wStart(r) <= Date.now() && Date.now() < wEnd(r);

  // Only official timed sessions count; Practice and Sprint qualifying are TBC.
  function nextSession() {
    const now = Date.now();
    let best = null;
    for (const r of RACES) {
      if (wEnd(r) <= now) continue;
      for (const day of schedule(r)) for (const s of day.sessions) {
        if (s.at && s.at > now && (!best || s.at < best.at)) best = { r, name: s.name, at: s.at };
      }
      if (best) break;
    }
    return best;
  }

  const countdown = (ms) => {
    let s = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(s / 86400); s %= 86400;
    const h = Math.floor(s / 3600); s %= 3600;
    const m = Math.floor(s / 60);
    return `${d}d ${pad(h)}h ${pad(m)}m ${pad(s % 60)}s`;
  };

  let target = null;
  function tickCountdown() {
    const cd = $("cd");
    if (!cd || target == null) return;
    const left = target - Date.now();
    if (left <= 0) return renderNext();
    cd.textContent = countdown(left);
  }

  function renderNext() {
    const el = $("next-race");
    const next = nextSession();
    if (!next) { target = null; el.textContent = "The 2027 season is complete."; return; }
    target = next.at;
    const tz = shownTZ(next.r);
    el.innerHTML = `<span class="nx-label">${isLive(next.r) ? "This weekend" : "Next up"}</span>
      <strong>${esc(next.r.country)} GP · ${next.name}</strong>
      <span class="cd" id="cd"></span>
      <span class="nx-when">${weekday(next.at, tz)} ${clock(next.at, tz)}${state.tz === "local" ? " your time" : " circuit time"}</span>`;
    tickCountdown();
  }
  setInterval(tickCountdown, 1000);

  // Saving
  function toggleSave(round) {
    const i = state.saved.indexOf(round);
    i < 0 ? state.saved.push(round) : state.saved.splice(i, 1);
    persist();
    toast(`${byRound(round).country} GP ${i < 0 ? "saved" : "removed from saved"}`);
    render();
    syncModalSave();
    // render() rebuilds the cards, so put keyboard focus back where it was.
    const btn = grid.querySelector(`[data-save="${round}"]`);
    if (btn && !modal.open) btn.focus();
  }

  // Modal
  function syncModalSave() {
    if (!state.open) return;
    const on = state.saved.includes(state.open);
    const b = $("m-save");
    b.setAttribute("aria-pressed", on);
    b.textContent = on ? "★ Saved" : "☆ Save race";
  }

  // Time zones: turn a circuit's local wall-clock time into a real instant (handles daylight saving).
  const viewerTZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zoneOffset = (ms, tz) => {
    const o = {};
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
      .formatToParts(new Date(ms)).forEach((p) => (o[p.type] = p.value));
    return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - ms;
  };
  const atLocal = (date, hhmm, tz) => {
    if (!hhmm) return null;
    const g = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), +hhmm.slice(0, 2), +hhmm.slice(2));
    return g - zoneOffset(g - zoneOffset(g, tz), tz);
  };
  const clock = (ms, tz) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);
  const weekday = (ms, tz) => new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(ms);
  const dayOfMonth = (ms, tz) => +new Intl.DateTimeFormat("en-US", { timeZone: tz, day: "numeric" }).format(ms);
  const shownTZ = (r) => (state.tz === "local" ? viewerTZ : r.tz);
  // Show the weekday only when the time lands on a different day than the weekend row.
  const timeLabel = (ms, tz, rowDate) => dayOfMonth(ms, tz) === rowDate.getUTCDate() ? clock(ms, tz) : `${clock(ms, tz)} ${weekday(ms, tz)}`;

  function schedule(r) {
    const T = r.t;
    const plan = r.sprint
      ? [[["Practice 1"], ["Sprint qualifying"]], [["Sprint", T.sprint], ["Qualifying", T.quali]], [["Grand Prix", T.race]]]
      : [[["Practice 1"], ["Practice 2"]], [["Practice 3"], ["Qualifying", T.quali]], [["Grand Prix", T.race]]];
    return plan.map((sessions, i) => {
      const date = addDays(r.start, i);
      return { date, sessions: sessions.map(([name, hhmm]) => ({ name, at: atLocal(date, hhmm, r.tz) })) };
    });
  }

  function renderSched() {
    const r = byRound(state.open);
    if (!r) return;
    const tz = shownTZ(r), name = tz.replace(/_/g, " ");
    $("tz-note").textContent = state.tz === "local" ? `Showing your time (${name})` : `Showing circuit time (${name})`;
    $("m-sched").innerHTML = schedule(r).map((day, i, all) => `
      <li class="${i === all.length - 1 ? "race" : ""}">
        <div class="dd"><b>${pad(day.date.getUTCDate())}</b><span>${WEEKDAYS[day.date.getUTCDay()]} · ${MONTHS[day.date.getUTCMonth()]}</span></div>
        <ul>${day.sessions.map((x) => `<li>${x.name}<em class="${x.at ? "" : "tbc"}">${x.at ? timeLabel(x.at, tz, day.date) : "TBC"}</em>${x.at ? `<button class="add" type="button" data-add="${esc(x.name)}" aria-label="Add ${esc(x.name)} to calendar" title="Add to calendar">+</button>` : ""}</li>`).join("")}</ul>
      </li>`).join("");
    $("remind").value = String(state.remind);
    document.querySelectorAll("#tz button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tz === state.tz));
  }

  let pushed = false;
  const baseTitle = document.title;

  function openModal(round, fromHash) {
    const r = byRound(round);
    state.open = round;
    modal.style.setProperty("--accent", r.accent);
    $("m-meta").textContent = `Round ${r.round} · ${r.region}${r.sprint ? " · Sprint weekend" : ""}`;
    $("m-title").innerHTML = `${flagImg(r)}${esc(r.country)}`;
    $("m-track").innerHTML = trackSVG(r, true);
    $("m-sub").textContent = `${r.city} · ${r.circuit}`;
    $("m-facts").innerHTML = [["Race day", `${WEEKDAYS[r.last.getUTCDay()]} ${r.last.getUTCDate()} ${MONTHS[r.last.getUTCMonth()]}`], ["Lap length", r.length], ["Circuit type", r.type], ["Format", r.sprint ? "Sprint weekend" : "Standard weekend"]]
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
    $("m-note").textContent = r.note;
    renderSched();
    syncModalSave();
    document.title = `${r.country} GP · ${baseTitle}`;
    if (!fromHash && location.hash !== `#r${round}`) {
      try { history.pushState(null, "", `#r${round}`); pushed = true; } catch {}
    }
    if (!modal.open) modal.showModal();
  }

  // Calendar export (RFC 5545: escape text, fold long lines, CRLF)
  const icsText = (s) => String(s).replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
  const fold = (line) => {
    let out = line.slice(0, 70), rest = line.slice(70);
    while (rest) { out += "\r\n " + rest.slice(0, 69); rest = rest.slice(69); }
    return out;
  };
  const utc = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const DURATION = { Sprint: 60, Qualifying: 60, "Grand Prix": 120 };

  // One event per official session. Practice and Sprint qualifying are skipped until their times are published.
  function sessionEvents(r) {
    const out = [];
    for (const day of schedule(r)) for (const s of day.sessions) {
      if (!s.at) continue;
      const label = s.name === "Grand Prix" ? "Race" : s.name;
      out.push({
        name: s.name,
        uid: `f1-2027-r${r.round}-${s.name.toLowerCase().replace(/\W+/g, "-")}@f1-calendar`,
        start: s.at,
        end: s.at + (DURATION[s.name] || 60) * 60000,
        summary: `F1 ${r.country} GP: ${label}`,
        location: `${r.circuit}, ${r.city}, ${r.country}`,
        desc: `2027 Formula 1 World Championship, round ${r.round}. Circuit time: ${clock(s.at, r.tz)} (${r.tz.replace(/_/g, " ")}).`,
      });
    }
    return out;
  }

  function eventICS(e, stamp) {
    const lines = ["BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${stamp}`, `DTSTART:${utc(e.start)}`, `DTEND:${utc(e.end)}`,
      `SUMMARY:${icsText(e.summary)}`, `LOCATION:${icsText(e.location)}`, `DESCRIPTION:${icsText(e.desc)}`];
    if (state.remind > 0) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(e.summary)}`, `TRIGGER:-PT${state.remind}M`, "END:VALARM");
    lines.push("END:VEVENT");
    return lines.map(fold).join("\r\n");
  }

  function download(name, events) {
    const stamp = utc(Date.now());
    const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//F1 2027 Calendar//EN", "CALSCALE:GREGORIAN",
      ...events.map((e) => eventICS(e, stamp)), "END:VCALENDAR"].join("\r\n") + "\r\n";
    const url = URL.createObjectURL(new Blob([body], { type: "text/calendar;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const remindText = () => (state.remind === 0 ? "no reminders" : state.remind === 1440 ? "1-day reminders" : `${state.remind}-min reminders`);

  // Toast
  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // Filters
  function setFormat(f) {
    state.format = f;
    document.querySelectorAll("#format-group button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.format === f));
  }
  function reset() {
    setFormat("all");
    state.region = "all"; state.search = "";
    $("region").value = "all"; $("search").value = "";
    render();
  }

  // Map view: real <button> pins over an SVG land shape, so it works with keyboard and screen readers.
  const mapEl = $("map-wrap"), tipEl = $("map-tip");
  const TIP = "Hover or focus a pin for a preview. Click to open the weekend.";
  function buildMap() {
    const land = $("map-land");
    land.setAttribute("viewBox", `0 0 ${WORLD.w} ${WORLD.h}`);
    land.innerHTML = `<path d="${WORLD.path}"/>`;
    $("map-box").style.aspectRatio = `${WORLD.w} / ${WORLD.h}`;
    $("map-pins").innerHTML = RACES.map((r, i) =>
      `<button class="pin${r.sprint ? " sprint" : ""}" type="button" data-open="${r.round}" data-r="${r.round}" style="left:${WORLD.pins[i][0]}%;top:${WORLD.pins[i][1]}%;--accent:${r.accent}" aria-label="${esc(r.country)} Grand Prix, ${r.dates}"></button>`).join("");
    tipEl.textContent = TIP;
  }
  function renderMap(list) {
    const on = new Set(list.map((r) => r.round));
    mapEl.querySelectorAll(".pin").forEach((p) => {
      p.disabled = !on.has(p.dataset.r);
      p.classList.toggle("dim", p.disabled);
      p.classList.toggle("next", p.dataset.r === hl);
    });
    // Zoom to whatever the filters leave, so picking a region fills the map with it.
    let z = 1, x0 = 0, y0 = 0;
    if (list.length && list.length < RACES.length) {
      const xs = list.map((r) => WORLD.pins[RACES.indexOf(r)][0] / 100), ys = list.map((r) => WORLD.pins[RACES.indexOf(r)][1] / 100);
      const pad = 0.08, lo = (v) => Math.max(0, Math.min(...v) - pad), hi = (v) => Math.min(1, Math.max(...v) + pad);
      const [xa, xb, ya, yb] = [lo(xs), hi(xs), lo(ys), hi(ys)];
      z = Math.max(1, Math.min(4.5, 1 / (xb - xa), 1 / (yb - ya)));
      x0 = Math.min(Math.max((xa + xb) / 2 - 0.5 / z, 0), 1 - 1 / z);
      y0 = Math.min(Math.max((ya + yb) / 2 - 0.5 / z, 0), 1 - 1 / z);
    }
    const box = $("map-box");
    box.style.setProperty("--z", z);
    box.style.transform = `scale(${z}) translate(${-x0 * 100}%, ${-y0 * 100}%)`;
  }
  function showTip(pin) {
    const r = pin && byRound(pin.dataset.r);
    tipEl.textContent = r ? `R${r.round} · ${r.country} · ${r.city} · ${r.dates}${r.sprint ? " · Sprint weekend" : ""}` : TIP;
  }
  mapEl.addEventListener("mouseover", (e) => showTip(e.target.closest(".pin")));
  mapEl.addEventListener("focusin", (e) => showTip(e.target.closest(".pin")));
  mapEl.addEventListener("mouseleave", () => showTip(null));
  mapEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-open]");
    if (b) openModal(b.dataset.open);
  });
  $("view-group").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    state.view = b.dataset.view;
    document.querySelectorAll("#view-group button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    render();
  });

  // Setup
  const regions = [...new Set(RACES.map((r) => r.region))];
  $("region").innerHTML = `<option value="all">All regions</option>` +
    regions.map((g) => `<option value="${g}">${g} (${RACES.filter((r) => r.region === g).length})</option>`).join("");
  $("n-all").textContent = RACES.length;
  $("n-sprint").textContent = RACES.filter((r) => r.sprint).length;
  $("n-standard").textContent = RACES.filter((r) => !r.sprint).length;

  grid.addEventListener("click", (e) => {
    const save = e.target.closest("[data-save]");
    if (save) return toggleSave(save.dataset.save);
    const open = e.target.closest("[data-open]");
    if (open) openModal(open.dataset.open);
  });
  $("format-group").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) { setFormat(b.dataset.format); render(); }
  });
  $("region").addEventListener("change", (e) => { state.region = e.target.value; render(); });
  $("search").addEventListener("input", (e) => { state.search = e.target.value; render(); });
  $("reset").addEventListener("click", reset);
  $("export-all").addEventListener("click", () => {
    const events = RACES.flatMap(sessionEvents);
    download("F1_2027_season.ics", events);
    toast(`Exported ${events.length} sessions (${remindText()})`);
  });
  $("m-save").addEventListener("click", () => toggleSave(state.open));
  $("m-ics").addEventListener("click", () => {
    const r = byRound(state.open), events = sessionEvents(r);
    download(`F1_2027_R${r.round}_${r.country.replace(/\s+/g, "_")}.ics`, events);
    toast(`Exported ${events.length} ${r.country} GP sessions (${remindText()})`);
  });
  $("m-sched").addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]");
    if (!b) return;
    const r = byRound(state.open), ev = sessionEvents(r).filter((x) => x.name === b.dataset.add);
    download(`F1_2027_R${r.round}_${b.dataset.add.replace(/\s+/g, "_")}.ics`, ev);
    toast(`Exported ${r.country} GP ${b.dataset.add} (${remindText()})`);
  });
  $("remind").addEventListener("change", (e) => {
    state.remind = +e.target.value;
    try { localStorage.setItem("f1_2027_remind", state.remind); } catch {}
  });
  $("m-close").addEventListener("click", () => modal.close());
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.close(); });
  modal.addEventListener("close", () => {
    state.open = null;
    document.title = baseTitle;
    const wasPushed = pushed;
    pushed = false;
    // Closing clears the link. If we added the history entry, step back over it instead of leaving a stale one.
    if (/^#r\d+$/.test(location.hash)) {
      if (wasPushed) history.back();
      else history.replaceState(null, "", location.pathname + location.search);
    }
  });

  function renderTimeline() {
    const t0 = RACES[0].start.getTime(), span = RACES[RACES.length - 1].start.getTime() - t0;
    $("timeline").innerHTML = RACES.map((r) =>
      `<button type="button" class="tick${r.sprint ? " sprint" : ""}${r.round === hl ? " next" : ""}" data-open="${r.round}" style="--accent:${r.accent};left:${((r.start.getTime() - t0) / span) * 100}%" aria-label="${esc(r.country)} Grand Prix, ${r.dates}" title="${esc(r.country)} · ${r.dates}"></button>`).join("");
  }
  $("timeline").addEventListener("click", (e) => {
    const b = e.target.closest("[data-open]");
    if (b) openModal(b.dataset.open);
  });

  $("tz").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    state.tz = b.dataset.tz;
    try { localStorage.setItem("f1_2027_tz", state.tz); } catch {}
    renderSched();
    renderNext();
  });

  buildMap();

  // Deep links: #r05 opens round 5. Back/forward and edited URLs are handled too.
  function route() {
    const m = /^#r(\d{2})$/.exec(location.hash);
    if (m && byRound(m[1])) { if (state.open !== m[1]) openModal(m[1], true); }
    else if (modal.open) modal.close();
  }
  window.addEventListener("popstate", route);
  window.addEventListener("hashchange", route);

  $("m-link").addEventListener("click", async () => {
    const url = `${location.origin === "null" ? "" : location.origin}${location.pathname}#r${state.open}`;
    try { await navigator.clipboard.writeText(url); toast("Link copied"); }
    catch { toast("Couldn't copy automatically. Copy the address bar instead."); }
  });

  render();
  renderNext();
  renderTimeline();
  route();
})();