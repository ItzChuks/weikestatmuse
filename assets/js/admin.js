// Weike Stat Muse — admin dashboard (PocketBase superuser login)
import {
  pb, listTournaments, loadTournamentData, buildGroupFixtures, buildKnockout, nextStep, getTie, stageTies, champion,
  shuffle, badge, esc, legsFor, STAGES, TIE_ORDER, initials,
} from "./core.js";
import { modal, toast, matchRow, drawAnimation, matchMeta } from "./ui.js";

const app = document.getElementById("app");
const tSelect = document.getElementById("tSelect");
const state = { tournaments: [], tid: null, data: null, matchFilter: "A", pendingDraw: null };

const isAdmin = () => pb.authStore.isValid && pb.authStore.record?.collectionName === "_superusers";
const errMsg = (e) => e?.response?.message || e?.message || "Something went wrong";

/* ---------------- auth ---------------- */
function viewLogin() {
  document.getElementById("adminBar").style.display = "none";
  document.getElementById("nav").style.display = "none";
  app.innerHTML = `
  <div class="card" style="max-width:420px;margin:40px auto">
    <div class="text-center mb-4"><div class="text-5xl">🔐</div><h2 class="display text-2xl font-bold mt-2">Admin login</h2>
    <p class="muted text-sm font-bold">Use your PocketBase superuser account.</p></div>
    <form id="loginForm" class="grid gap-3">
      <div><label class="lbl">Email</label><input class="input" type="email" name="email" required autocomplete="username"></div>
      <div><label class="lbl">Password</label><input class="input" type="password" name="password" required autocomplete="current-password"></div>
      <button class="btn btn-green mt-2" type="submit">Log in</button>
    </form>
  </div>`;
  app.querySelector("#loginForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const btn = e.target.querySelector("button");
    btn.disabled = true;
    try {
      await pb.collection("_superusers").authWithPassword(f.get("email"), f.get("password"));
      toast("Welcome back! 👋");
      start();
    } catch (err) {
      toast("Login failed — check email/password", "err");
      btn.disabled = false;
    }
  };
}

document.getElementById("logout").onclick = () => { pb.authStore.clear(); viewLogin(); };

/* ---------------- boot ---------------- */
async function start() {
  if (!isAdmin()) return viewLogin();
  document.getElementById("adminBar").style.display = "";
  document.getElementById("nav").style.display = "";
  try {
    state.tournaments = await listTournaments();
  } catch (e) {
    app.innerHTML = `<div class="card empty"><div class="big">🔌</div><p>Can't reach PocketBase.</p><p class="text-sm">${esc(errMsg(e))}</p></div>`;
    return;
  }
  if (!state.tournaments.length) {
    tSelect.innerHTML = "";
    app.innerHTML = `<div class="card empty"><div class="big">🏟️</div><p class="text-lg">No tournament yet</p><p class="text-sm mb-4">Create one to get started.</p><button class="btn btn-green" id="firstT">+ Create tournament</button></div>`;
    app.querySelector("#firstT").onclick = newTournament;
    return;
  }
  if (!state.tournaments.find((t) => t.id === state.tid)) state.tid = state.tournaments[0].id;
  tSelect.innerHTML = state.tournaments.map((t) => `<option value="${t.id}">${t.active ? "★ " : ""}${esc(t.name)}</option>`).join("");
  tSelect.value = state.tid;
  await reload();
}

tSelect.onchange = async () => { state.tid = tSelect.value; state.pendingDraw = null; await reload(); };
document.getElementById("newT").onclick = () => newTournament();

async function reload() {
  state.data = await loadTournamentData(state.tid);
  await syncStatus();
  render();
}

// keep tournament.status in line with what has been generated / decided
async function syncStatus() {
  const d = state.data;
  let s = "setup";
  if (d.matches.some((m) => m.stage === "group")) s = "group";
  if (d.matches.some((m) => m.stage !== "group")) s = "knockout";
  if (champion(d.matches)) s = "finished";
  if (d.tournament.status !== s) {
    d.tournament = await pb.collection("tournaments").update(d.tournament.id, { status: s });
  }
}

window.addEventListener("hashchange", () => state.data && render());
function route() { return (location.hash.replace(/^#\/?/, "") || "settings").split("/")[0]; }

function render() {
  const r = route();
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.r === r));
  const views = { settings: viewSettings, teams: viewTeams, draw: viewDraw, matches: viewMatches, knockout: viewKnockout };
  app.innerHTML = statusStrip() + (views[r] || viewSettings)();
  (binders[r] || binders.settings)();
}

function statusStrip() {
  const d = state.data, step = nextStep(d);
  const played = d.matches.filter((m) => m.played).length;
  return `<div class="card mb-5" style="padding:14px 18px">
    <div class="flex flex-wrap items-center gap-2 text-sm font-extrabold">
      <span class="pill ${d.teams.length === 10 ? "pill-green" : "pill-coral"}">Teams ${d.teams.length}/10</span>
      <span class="pill ${d.teams.some((t) => t.group) ? "pill-green" : "pill-sun"}">${d.teams.some((t) => t.group) ? "Drawn" : "Not drawn"}</span>
      <span class="pill pill-sky">Played ${played}/${d.matches.length}</span>
      <span class="pill">Status: ${esc(d.tournament.status || "setup")}</span>
      <span class="muted ml-auto">👉 ${esc(step.msg)}</span>
    </div></div>`;
}

const seg = (name, value, opts) => `<div class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${value === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
function bindSegs(root) {
  root.querySelectorAll("[data-seg]").forEach((s) => s.querySelectorAll("button").forEach((b) => b.onclick = () => {
    s.querySelectorAll("button").forEach((x) => x.classList.remove("on"));
    b.classList.add("on");
  }));
}
const segVal = (root, name) => root.querySelector(`[data-seg="${name}"] .on`)?.dataset.v;

function settingsFields(t = {}) {
  return `
    <div class="grid gap-4">
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="lbl">Tournament name</label><input class="input" name="name" required value="${esc(t.name || "")}" placeholder="e.g. Weike Cup"></div>
        <div><label class="lbl">Season / edition</label><input class="input" name="season" value="${esc(t.season || "")}" placeholder="e.g. 2026"></div>
      </div>
      <div><label class="lbl">Group stage</label>${seg("group_legs", t.group_legs || "one", [["one", "One leg (4 games each)"], ["two", "Two legs — home &amp; away (8 games each)"]])}</div>
      <div><label class="lbl">Quarter &amp; semi-finals</label>${seg("knockout_legs", t.knockout_legs || "one", [["one", "One leg"], ["two", "Two legs"]])}</div>
      <div><label class="lbl">Final</label>${seg("final_legs", t.final_legs || "one", [["one", "One leg"], ["two", "Two legs"]])}</div>
      <div><label class="lbl">Quarter-final pairing</label>${seg("knockout_draw", t.knockout_draw || "crossover", [["crossover", "Seeded crossover (A1 v B4…)"], ["random", "Random shuffle"]])}</div>
      <label class="flex items-center gap-2 font-extrabold"><input type="checkbox" name="active" ${t.active || !t.id ? "checked" : ""} class="w-5 h-5 accent-green-600"> Show this tournament first on the public site</label>
    </div>`;
}
function readSettings(root) {
  const f = (n) => root.querySelector(`[name="${n}"]`);
  return {
    name: f("name").value.trim(),
    season: f("season").value.trim(),
    group_legs: segVal(root, "group_legs"),
    knockout_legs: segVal(root, "knockout_legs"),
    final_legs: segVal(root, "final_legs"),
    knockout_draw: segVal(root, "knockout_draw"),
    active: f("active").checked,
  };
}
async function makeOnlyActive(id) {
  const others = state.tournaments.filter((t) => t.active && t.id !== id);
  await Promise.all(others.map((t) => pb.collection("tournaments").update(t.id, { active: false })));
}

function newTournament() {
  const m = modal(`<h3 class="display text-2xl font-bold mb-4">🏟️ New tournament</h3><form id="ntForm">${settingsFields()}<button class="btn btn-green mt-5 w-full" type="submit">Create tournament</button></form>`, { wide: true });
  bindSegs(m.el);
  m.el.querySelector("#ntForm").onsubmit = async (e) => {
    e.preventDefault();
    const body = readSettings(m.el);
    try {
      const t = await pb.collection("tournaments").create({ ...body, status: "setup" });
      if (body.active) await makeOnlyActive(t.id);
      state.tid = t.id;
      m.close();
      toast("Tournament created 🎉");
      location.hash = "#/teams";
      await start();
    } catch (err) { toast(errMsg(err), "err"); }
  };
}

/* ---------------- Settings ---------------- */
function viewSettings() {
  const t = state.data.tournament;
  const drawn = state.data.matches.length > 0;
  return `<div class="card"><h3 class="card-title">⚙️ Tournament settings</h3>
    ${drawn ? `<p class="pill pill-sun mb-4" style="white-space:normal">Heads up: leg changes apply to fixtures generated <b>after</b> saving. Group legs need a re-draw; knockout legs apply when the next round is generated.</p>` : ""}
    <form id="setForm">${settingsFields(t)}
      <div class="flex gap-3 mt-5 flex-wrap"><button class="btn btn-green" type="submit">Save settings</button><button class="btn btn-red ml-auto" type="button" id="delT">Delete tournament</button></div>
    </form></div>`;
}

const binders = {
  settings() {
    bindSegs(app);
    app.querySelector("#setForm").onsubmit = async (e) => {
      e.preventDefault();
      const body = readSettings(app);
      try {
        await pb.collection("tournaments").update(state.tid, body);
        if (body.active) await makeOnlyActive(state.tid);
        toast("Settings saved ✅");
        await start();
      } catch (err) { toast(errMsg(err), "err"); }
    };
    app.querySelector("#delT").onclick = async () => {
      if (!confirm(`Delete "${state.data.tournament.name}" with all its teams, matches and goals? This can't be undone.`)) return;
      await pb.collection("tournaments").delete(state.tid);
      state.tid = null;
      toast("Tournament deleted");
      await start();
    };
  },

  teams() {
    app.querySelector("#addTeam")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      fd.append("tournament", state.tid);
      fd.set("short", (fd.get("short") || initials(fd.get("name"))).toUpperCase().slice(0, 4));
      if (!fd.get("logo")?.size) fd.delete("logo");
      try { await pb.collection("teams").create(fd); toast("Team added ✅"); await reload(); }
      catch (err) { toast(errMsg(err), "err"); }
    });
    app.querySelector("#bulkBtn")?.addEventListener("click", async () => {
      const names = app.querySelector("#bulk").value.split("\n").map((s) => s.trim()).filter(Boolean);
      const room = 10 - state.data.teams.length;
      if (!names.length) return;
      if (names.length > room) return toast(`Only ${room} slot(s) left`, "err");
      const colors = ["#16a34a", "#2563eb", "#dc2626", "#d97706", "#7c3aed", "#db2777", "#0891b2", "#65a30d", "#ea580c", "#4f46e5"];
      try {
        for (const [i, name] of names.entries()) {
          await pb.collection("teams").create({ tournament: state.tid, name, short: initials(name).slice(0, 4), color: colors[(state.data.teams.length + i) % 10] });
        }
        toast(`${names.length} team(s) added ✅`);
        await reload();
      } catch (err) { toast(errMsg(err), "err"); }
    });
    app.querySelectorAll("[data-edit-team]").forEach((b) => b.onclick = () => editTeam(b.dataset.editTeam));
  },

  draw() {
    app.querySelector("#shuffleBtn")?.addEventListener("click", runShuffle);
    app.querySelector("#saveDraw")?.addEventListener("click", saveDraw);
  },

  matches() {
    app.querySelectorAll("[data-mf]").forEach((b) => b.onclick = () => { state.matchFilter = b.dataset.mf; render(); });
    app.querySelectorAll("[data-match]").forEach((b) => b.onclick = () => editMatch(b.dataset.match));
  },

  knockout() {
    app.querySelector("#genBtn")?.addEventListener("click", generateNext);
    app.querySelector("#resetKo")?.addEventListener("click", resetKnockout);
    app.querySelectorAll("[data-match]").forEach((b) => b.onclick = () => editMatch(b.dataset.match));
  },
};

/* ---------------- Teams ---------------- */
function viewTeams() {
  const d = state.data, n = d.teams.length;
  return `<div class="grid-2">
    <div class="card"><h3 class="card-title">👕 Teams <span class="pill ${n === 10 ? "pill-green" : "pill-sun"}">${n}/10</span></h3>
      ${n ? `<div class="grid gap-2">${d.teams.map((t) => `<div class="flex items-center gap-3 p-2 rounded-2xl border-2" style="border-color:var(--line)">
          ${badge(t, 38)}<div class="min-w-0"><div class="font-extrabold truncate">${esc(t.name)}</div><div class="text-xs muted font-bold">${esc(t.short || "")}${t.group ? ` · Group ${t.group}` : ""}</div></div>
          <button class="btn btn-sm btn-ghost ml-auto" data-edit-team="${t.id}">Edit</button></div>`).join("")}</div>` : `<p class="muted">No teams yet — add them on the right.</p>`}
    </div>
    <div class="grid gap-5 content-start">
      ${n < 10 ? `<div class="card"><h3 class="card-title">➕ Add a team</h3>
        <form id="addTeam" class="grid gap-3">
          <div><label class="lbl">Team name</label><input class="input" name="name" required maxlength="60"></div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="lbl">Short code</label><input class="input" name="short" maxlength="4" placeholder="Auto"></div>
            <div><label class="lbl">Colour</label><input class="input" type="color" name="color" value="#16a34a" style="height:46px;padding:4px"></div>
          </div>
          <div><label class="lbl">Logo (optional, max 2MB)</label><input class="input" type="file" name="logo" accept="image/*"></div>
          <button class="btn btn-green" type="submit">Add team</button>
        </form></div>
      <div class="card"><h3 class="card-title">⚡ Quick add</h3><p class="muted text-sm font-bold mb-2">One team per line (${10 - n} slot${10 - n === 1 ? "" : "s"} left).</p>
        <textarea id="bulk" class="input" rows="6" placeholder="Lions FC&#10;Eagles United&#10;..."></textarea>
        <button class="btn btn-sun mt-3" id="bulkBtn">Add all</button></div>` : `<div class="card"><h3 class="card-title">✅ All 10 teams in</h3><p class="muted font-bold mb-3">Head to the draw to shuffle them into groups.</p><a class="btn btn-green" href="#/draw">Go to draw →</a></div>`}
    </div></div>`;
}

function editTeam(id) {
  const t = state.data.teamMap[id];
  const m = modal(`<h3 class="display text-2xl font-bold mb-4 flex items-center gap-3">${badge(t, 44)} Edit team</h3>
    <form id="etForm" class="grid gap-3">
      <div><label class="lbl">Team name</label><input class="input" name="name" required value="${esc(t.name)}"></div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="lbl">Short code</label><input class="input" name="short" maxlength="4" value="${esc(t.short || "")}"></div>
        <div><label class="lbl">Colour</label><input class="input" type="color" name="color" value="${esc(t.color || "#16a34a")}" style="height:46px;padding:4px"></div>
      </div>
      <div><label class="lbl">Logo ${t.logo ? "(upload to replace)" : ""}</label><input class="input" type="file" name="logo" accept="image/*"></div>
      ${t.logo ? `<label class="flex items-center gap-2 font-bold text-sm"><input type="checkbox" name="removeLogo" class="accent-red-600"> Remove current logo</label>` : ""}
      <div class="flex gap-3 mt-2"><button class="btn btn-green" type="submit">Save</button><button class="btn btn-red ml-auto" type="button" id="delTeam">Delete</button></div>
    </form>`);
  m.el.querySelector("#etForm").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const remove = fd.get("removeLogo");
    fd.delete("removeLogo");
    if (!fd.get("logo")?.size) fd.delete("logo");
    fd.set("short", String(fd.get("short") || "").toUpperCase());
    try {
      await pb.collection("teams").update(id, fd);
      if (remove) await pb.collection("teams").update(id, { logo: null });
      m.close(); toast("Team saved ✅"); await reload();
    } catch (err) { toast(errMsg(err), "err"); }
  };
  m.el.querySelector("#delTeam").onclick = async () => {
    if (!confirm(`Delete ${t.name}? Their matches and goals will be removed too.`)) return;
    await pb.collection("teams").delete(id);
    m.close(); toast("Team deleted"); await reload();
  };
}

/* ---------------- Draw ---------------- */
function viewDraw() {
  const d = state.data;
  const drawn = d.teams.some((t) => t.group);
  const ready = d.teams.length === 10;
  const hasResults = d.matches.some((m) => m.played);
  return `<div class="card">
    <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div><h3 class="card-title m-0">🎲 Group draw</h3><p class="muted text-sm font-bold">Shuffle 10 teams into Group A and Group B (5 each). Fixtures are created when you save.</p></div>
      <div class="flex gap-2 flex-wrap">
        <button class="btn btn-sun" id="shuffleBtn" ${ready ? "" : "disabled"}>${state.pendingDraw ? "🔄 Shuffle again" : "🎲 Shuffle the pot"}</button>
        ${state.pendingDraw ? `<button class="btn btn-green" id="saveDraw">💾 Save draw &amp; create fixtures</button>` : ""}
      </div>
    </div>
    ${!ready ? `<p class="pill pill-coral">You need exactly 10 teams (currently ${d.teams.length}).</p>` : ""}
    ${hasResults && state.pendingDraw ? `<p class="pill pill-coral mb-3" style="white-space:normal">Saving a new draw deletes ALL existing matches, results and goal records for this tournament.</p>` : ""}
    <div id="drawBox">${drawn && !state.pendingDraw ? groupsPreview(d.teams) : !state.pendingDraw ? `<div class="empty"><div class="big">🎱</div><p>Hit “Shuffle the pot” to run the draw.</p></div>` : ""}</div>
  </div>`;
}

function groupsPreview(teams) {
  return `<div class="draw-groups">${["A", "B"].map((g) => `<div class="draw-group g${g}"><h4>Group ${g}</h4><div class="slots">
    ${teams.filter((t) => t.group === g).sort((a, b) => a.draw_order - b.draw_order).map((t) => `<div class="chip">${badge(t, 26)}<span>${esc(t.name)}</span></div>`).join("")}
  </div></div>`).join("")}</div>`;
}

async function runShuffle() {
  const order = shuffle(state.data.teams).map((t, i) => ({ ...t, group: i % 2 === 0 ? "A" : "B", draw_order: i }));
  state.pendingDraw = order;
  render();
  const btns = app.querySelectorAll("#shuffleBtn, #saveDraw");
  btns.forEach((b) => (b.disabled = true));
  await drawAnimation(app.querySelector("#drawBox"), order, { speed: 520 });
  btns.forEach((b) => (b.disabled = false));
}

async function saveDraw() {
  const d = state.data, order = state.pendingDraw;
  if (!order) return;
  if (d.matches.length && !confirm("Replace the current draw? All existing fixtures, results and goals for this tournament will be deleted.")) return;
  const btn = app.querySelector("#saveDraw");
  btn.disabled = true; btn.textContent = "Saving…";
  try {
    for (const m of d.matches) await pb.collection("matches").delete(m.id); // goals cascade
    for (const t of order) await pb.collection("teams").update(t.id, { group: t.group, draw_order: t.draw_order });
    const fixtures = buildGroupFixtures(d.tournament, order);
    for (const f of fixtures) await pb.collection("matches").create(f);
    state.pendingDraw = null;
    toast(`Draw saved — ${fixtures.length} fixtures created 🎉`);
    location.hash = "#/matches";
    await reload();
  } catch (err) {
    toast(errMsg(err), "err");
    btn.disabled = false; btn.textContent = "💾 Save draw & create fixtures";
  }
}

/* ---------------- Matches ---------------- */
function viewMatches() {
  const d = state.data, f = state.matchFilter;
  if (!d.matches.length) return `<div class="card empty"><div class="big">📅</div><p>No fixtures yet. Run the draw first.</p><a href="#/draw" class="btn btn-green mt-3">Go to draw</a></div>`;
  const opts = [["A", "Group A"], ["B", "Group B"], ["qf", "Quarter-finals"], ["sf", "Semi-finals"], ["final", "Final"], ["todo", "Not played"]];
  let list = d.matches;
  if (f === "A" || f === "B") list = list.filter((m) => m.stage === "group" && m.group === f);
  else if (f === "todo") list = list.filter((m) => !m.played);
  else list = list.filter((m) => m.stage === f);
  return `<div class="section-head" style="margin-top:0"><h2>Matches &amp; goals</h2><span class="muted text-sm font-bold">Tap a match to enter the score and scorers</span></div>
    <div class="seg mb-5">${opts.map(([k, l]) => `<button data-mf="${k}" class="${f === k ? "on" : ""}">${l}</button>`).join("")}</div>
    ${list.length ? `<div class="grid-2">${list.map((m) => matchRow(m, d)).join("")}</div>` : `<div class="card empty"><p>Nothing here yet.</p></div>`}`;
}

function isDecidingLeg(m) {
  if (m.stage === "group") return false;
  return (m.leg || 1) === Math.max(...state.data.matches.filter((x) => x.tie === m.tie).map((x) => x.leg || 1));
}

function toLocalInput(d) {
  if (!d) return "";
  const dt = new Date(d.replace(" ", "T"));
  if (isNaN(dt)) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}T${p(dt.getHours())}:${p(dt.getMinutes())}`;
}

function editMatch(id) {
  const d = state.data;
  const m = d.matches.find((x) => x.id === id);
  const h = d.teamMap[m.home], a = d.teamMap[m.away];
  const pensOk = isDecidingLeg(m);
  const md = modal(`
    <div class="muted text-sm font-bold text-center">${esc(matchMeta(m))}</div>
    <form id="mForm">
      <div class="md-head">
        <div class="md-team">${badge(h, 52)}<b>${esc(h?.name)}</b><input class="input text-center display" style="font-size:1.6rem;max-width:90px" type="number" min="0" name="home_goals" value="${m.played ? m.home_goals : ""}" placeholder="0"></div>
        <div class="md-score" style="font-size:1.4rem">–</div>
        <div class="md-team">${badge(a, 52)}<b>${esc(a?.name)}</b><input class="input text-center display" style="font-size:1.6rem;max-width:90px" type="number" min="0" name="away_goals" value="${m.played ? m.away_goals : ""}" placeholder="0"></div>
      </div>
      ${pensOk ? `<div class="rounded-2xl p-3 mb-3" style="background:var(--sun-l)"><label class="lbl">Penalty shoot-out (only if level${legsFor(d.tournament, m.stage) === 2 ? " on aggregate" : ""})</label>
        <div class="grid grid-cols-2 gap-3"><input class="input" type="number" min="0" name="home_pens" value="${m.home_pens || ""}" placeholder="${esc(h?.short || "Home")} pens"><input class="input" type="number" min="0" name="away_pens" value="${m.away_pens || ""}" placeholder="${esc(a?.short || "Away")} pens"></div></div>` : ""}
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="lbl">Kick-off</label><input class="input" type="datetime-local" name="kickoff" value="${toLocalInput(m.kickoff)}"></div>
        <div><label class="lbl">Venue</label><input class="input" name="venue" value="${esc(m.venue || "")}" maxlength="80"></div>
      </div>
      <label class="flex items-center gap-2 font-extrabold mt-4"><input type="checkbox" name="played" class="w-5 h-5 accent-green-600" ${m.played ? "checked" : ""}> Full time — count this result</label>
      <div class="flex gap-2 mt-4 flex-wrap"><button class="btn btn-green" type="submit">Save match</button>
        ${m.played ? `<button type="button" class="btn btn-ghost btn-sm ml-auto" id="clearRes">Clear result</button>` : ""}</div>
    </form>
    <hr class="my-5" style="border-color:var(--line)">
    <div class="flex items-center justify-between mb-2"><h4 class="font-extrabold">⚽ Goal scorers</h4><button class="btn btn-sm btn-sun" id="fromGoals" type="button">Use goals as score</button></div>
    <div id="goalList"></div>
    <form id="gForm" class="grid gap-2 mt-3 p-3 rounded-2xl" style="background:#fbf8f1">
      <div class="grid grid-cols-2 gap-2">
        <select class="input" name="side"><option value="home">${esc(h?.name)}</option><option value="away">${esc(a?.name)}</option></select>
        <select class="input" name="kind"><option value="regular">Goal</option><option value="penalty">Penalty</option><option value="own_goal">Own goal</option></select>
      </div>
      <div class="grid gap-2" style="grid-template-columns:1fr 90px">
        <input class="input" name="player" required placeholder="Scorer name" maxlength="60" list="playerNames">
        <input class="input" name="minute" type="number" min="0" max="130" placeholder="Min">
      </div>
      <datalist id="playerNames">${[...new Set(d.goals.filter((g) => g.team === m.home || g.team === m.away).map((g) => g.player))].map((p) => `<option value="${esc(p)}">`).join("")}</datalist>
      <p class="text-xs muted font-bold">For an own goal, pick the team that <u>benefits</u> and type the player who scored it.</p>
      <button class="btn btn-green btn-sm" type="submit">+ Add goal</button>
    </form>`, { wide: true });

  const goalBox = md.el.querySelector("#goalList");
  const drawGoals = () => {
    const gs = state.data.goals.filter((g) => g.match === id).sort((x, y) => (x.minute || 0) - (y.minute || 0));
    goalBox.innerHTML = gs.length ? gs.map((g) => `<div class="flex items-center gap-2 py-1.5 border-b" style="border-color:#f3eee2">
      ${badge(d.teamMap[g.team], 22)}<span class="font-extrabold">${esc(g.player)}</span>
      <span class="muted text-sm">${g.minute ? g.minute + "'" : ""} ${g.kind === "penalty" ? "(pen)" : g.kind === "own_goal" ? "(OG)" : ""}</span>
      <button class="btn btn-sm btn-ghost ml-auto" data-del-goal="${g.id}">✕</button></div>`).join("") : `<p class="muted text-sm">No scorers added yet.</p>`;
    goalBox.querySelectorAll("[data-del-goal]").forEach((b) => b.onclick = async () => {
      await pb.collection("goals").delete(b.dataset.delGoal);
      state.data.goals = state.data.goals.filter((g) => g.id !== b.dataset.delGoal);
      drawGoals();
    });
  };
  drawGoals();

  md.el.querySelector("#gForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const g = await pb.collection("goals").create({
        tournament: state.tid, match: id, team: f.get("side") === "home" ? m.home : m.away,
        player: f.get("player").trim(), minute: Number(f.get("minute")) || 0, kind: f.get("kind"),
      });
      state.data.goals.push(g);
      e.target.player.value = ""; e.target.minute.value = "";
      e.target.player.focus();
      drawGoals();
    } catch (err) { toast(errMsg(err), "err"); }
  };

  md.el.querySelector("#fromGoals").onclick = () => {
    const gs = state.data.goals.filter((g) => g.match === id);
    md.el.querySelector('[name="home_goals"]').value = gs.filter((g) => g.team === m.home).length;
    md.el.querySelector('[name="away_goals"]').value = gs.filter((g) => g.team === m.away).length;
    md.el.querySelector('[name="played"]').checked = true;
  };

  md.el.querySelector("#clearRes")?.addEventListener("click", async () => {
    await pb.collection("matches").update(id, { played: false, home_goals: 0, away_goals: 0, home_pens: 0, away_pens: 0 });
    md.close(); toast("Result cleared"); await reload();
  });

  md.el.querySelector("#mForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = {
      home_goals: Number(f.get("home_goals")) || 0,
      away_goals: Number(f.get("away_goals")) || 0,
      home_pens: Number(f.get("home_pens")) || 0,
      away_pens: Number(f.get("away_pens")) || 0,
      played: !!f.get("played"),
      venue: f.get("venue") || "",
      kickoff: f.get("kickoff") ? new Date(f.get("kickoff")).toISOString() : "",
    };
    // auto-tick "played" when a score is typed
    if (!body.played && (f.get("home_goals") !== "" || f.get("away_goals") !== "") && !m.played) body.played = true;
    const gs = state.data.goals.filter((g) => g.match === id);
    const gh = gs.filter((g) => g.team === m.home).length, ga = gs.filter((g) => g.team === m.away).length;
    if (body.played && gs.length && (gh !== body.home_goals || ga !== body.away_goals) && !confirm(`Scorers listed add up to ${gh}–${ga}, but the score is ${body.home_goals}–${body.away_goals}. Save anyway?`)) return;
    try {
      await pb.collection("matches").update(id, body);
      md.close(); toast("Match saved ✅"); await reload();
      const tie = m.tie && getTie(state.data.matches, m.tie);
      if (tie?.needsPens) toast(`${m.tie} is level — add penalties on the deciding leg`, "err");
    } catch (err) { toast(errMsg(err), "err"); }
  };
}

/* ---------------- Knockout ---------------- */
function viewKnockout() {
  const d = state.data, step = nextStep(d);
  const t = d.tournament;
  const stages = ["qf", "sf", "final"].filter((s) => d.matches.some((m) => m.stage === s));
  return `<div class="card">
    <h3 class="card-title">🏆 Knockout control</h3>
    <p class="font-bold mb-1">${esc(step.msg)}</p>
    <p class="muted text-sm font-bold mb-4">QF/SF: ${legsFor(t, "qf") === 2 ? "two legs" : "one leg"} · Final: ${legsFor(t, "final") === 2 ? "two legs" : "one leg"} · Pairing: ${t.knockout_draw === "random" ? "random shuffle" : "seeded crossover"} <a href="#/settings" class="underline">change</a></p>
    <div class="flex gap-2 flex-wrap">
      ${step.stage ? `<button class="btn btn-green" id="genBtn" ${step.ready ? "" : "disabled"}>Generate ${STAGES[step.stage]}</button>` : ""}
      ${stages.length ? `<button class="btn btn-red btn-sm ml-auto" id="resetKo">Reset knockout</button>` : ""}
    </div>
  </div>
  ${stages.map((s) => `<div class="section-head"><h2>${STAGES[s]}</h2></div>
    <div class="grid-2">${stageTies(d.matches, s).map((tie) => `<div class="card" style="padding:14px">
      <div class="flex justify-between items-center mb-2"><b class="display">${tie.code}</b>
      ${tie.winner ? `<span class="pill pill-green">Through: ${esc(d.teamMap[tie.winner]?.name)}</span>` : tie.needsPens ? `<span class="pill pill-coral">Level — add pens</span>` : `<span class="pill pill-sun">In progress</span>`}</div>
      <div class="matches">${tie.legs.map((l) => matchRow(l, d)).join("")}</div>
      ${tie.legs.length > 1 && tie.legs.some((l) => l.played) ? `<p class="text-center text-sm font-extrabold mt-2">Aggregate: ${esc(d.teamMap[tie.teamA]?.short || "")} ${tie.aggA} – ${tie.aggB} ${esc(d.teamMap[tie.teamB]?.short || "")}</p>` : ""}
    </div>`).join("")}</div>`).join("")}`;
}

async function generateNext() {
  const step = nextStep(state.data);
  if (!step.stage || !step.ready) return;
  const btn = app.querySelector("#genBtn");
  btn.disabled = true;
  try {
    const fixtures = buildKnockout(state.data, step.stage);
    for (const f of fixtures) await pb.collection("matches").create(f);
    toast(`${STAGES[step.stage]} created 🎉`);
    await reload();
  } catch (err) { toast(errMsg(err), "err"); btn.disabled = false; }
}

async function resetKnockout() {
  if (!confirm("Delete ALL knockout matches (and their goals)? Group results stay.")) return;
  for (const m of state.data.matches.filter((x) => x.stage !== "group")) await pb.collection("matches").delete(m.id);
  toast("Knockout reset");
  await reload();
}

start();
