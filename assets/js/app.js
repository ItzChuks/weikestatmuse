// Weike Stat Muse — public site
import {
  pb, listTournaments, loadTournamentData, standings, stageTies, getTie, champion, teamRecords, topScorers,
  tournamentTotals, legsFor, badge, esc, STAGES, TIE_ORDER,
} from "./core.js";
import { modal, matchRow, matchDetailHtml, drawAnimation, matchMeta } from "./ui.js";

const app = document.getElementById("app");
const tSelect = document.getElementById("tSelect");
const state = { tournaments: [], tid: null, data: null, fixtureFilter: "all", recSort: "GF" };

/* ---------- boot ---------- */
async function boot() {
  try {
    state.tournaments = await listTournaments();
  } catch (e) {
    app.innerHTML = empty("🔌", "Can't reach the stats server right now.", "Check the PocketBase URL in assets/js/config.js.");
    return;
  }
  if (!state.tournaments.length) {
    app.innerHTML = empty("🏟️", "No tournament yet.", "The admin will set one up soon.");
    return;
  }
  const fromUrl = new URLSearchParams(location.search).get("t");
  state.tid = state.tournaments.find((t) => t.id === fromUrl)?.id || state.tournaments[0].id;
  if (state.tournaments.length > 1) {
    tSelect.style.display = "";
    tSelect.innerHTML = state.tournaments.map((t) => `<option value="${t.id}">${esc(t.name)}${t.season ? " · " + esc(t.season) : ""}</option>`).join("");
    tSelect.value = state.tid;
    tSelect.onchange = async () => {
      state.tid = tSelect.value;
      history.replaceState(null, "", `?t=${state.tid}${location.hash}`);
      await reload();
    };
  }
  await reload();
  subscribe();
}

async function reload() {
  state.data = await loadTournamentData(state.tid);
  render();
}

let timer;
function subscribe() {
  const refresh = () => { clearTimeout(timer); timer = setTimeout(() => reload().catch(() => {}), 400); };
  ["matches", "goals", "teams", "tournaments"].forEach((c) => pb.collection(c).subscribe("*", refresh).catch(() => {}));
}

window.addEventListener("hashchange", () => state.data && render());

/* ---------- router ---------- */
function route() { return (location.hash.replace(/^#\/?/, "") || "home").split("/")[0]; }

function render() {
  const r = route();
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.r === r));
  const views = { home: viewHome, groups: viewGroups, fixtures: viewFixtures, knockout: viewKnockout, goals: viewGoals };
  app.innerHTML = (views[r] || viewHome)();
  bind();
}

function bind() {
  app.querySelectorAll("[data-match]").forEach((el) => el.addEventListener("click", () => openMatch(el.dataset.match)));
  app.querySelectorAll("[data-team]").forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); openTeam(el.dataset.team); }));
  app.querySelectorAll("[data-tie]").forEach((el) => el.addEventListener("click", () => openTie(el.dataset.tie)));
  app.querySelectorAll("[data-ff]").forEach((el) => el.addEventListener("click", () => { state.fixtureFilter = el.dataset.ff; render(); }));
  app.querySelectorAll("[data-sort]").forEach((el) => el.addEventListener("click", () => { state.recSort = el.dataset.sort; render(); }));
  app.querySelector("#replayDraw")?.addEventListener("click", replayDraw);
}

const empty = (icon, title, sub = "") => `<div class="card empty"><div class="big">${icon}</div><p class="text-lg mt-2">${title}</p><p class="text-sm">${sub}</p></div>`;
const legsLabel = (n) => (n === 2 ? "Two legs" : "One leg");

/* ---------- views ---------- */
function viewHome() {
  const d = state.data, t = d.tournament;
  const tot = tournamentTotals(d);
  const scorers = topScorers(d);
  const champ = champion(d.matches);
  const results = d.matches.filter((m) => m.played).sort((a, b) => (b.updated > a.updated ? 1 : -1)).slice(0, 4);
  const upcoming = d.matches.filter((m) => !m.played).slice(0, 4);
  const pct = tot.total ? Math.round((tot.played / tot.total) * 100) : 0;
  const stageNow = { setup: "Getting ready", group: "Group stage", knockout: "Knockout stage", finished: "Finished" }[t.status] || "Getting ready";

  return `
  <section class="hero">
    <span class="pill" style="background:rgba(255,255,255,.2);color:#fff">${esc(stageNow)}</span>
    <h1>${esc(t.name)}</h1>
    <p class="font-bold opacity-90">${esc(t.season || "")} ${t.season ? "·" : ""} 10 teams · 2 groups · top 4 go through</p>
    <div class="chips">
      <span>Groups: ${legsLabel(legsFor(t, "group"))}</span>
      <span>Knockout: ${legsLabel(legsFor(t, "qf"))}</span>
      <span>Final: ${legsLabel(legsFor(t, "final"))}</span>
    </div>
    ${tot.total ? `<div class="progress"><div style="width:${pct}%"></div></div><p class="text-sm font-bold mt-2 relative z-10">${tot.played} of ${tot.total} matches played</p>` : ""}
  </section>

  ${champ ? `<div class="champion mt-5"><span class="trophy">🏆</span><h2 class="text-2xl mt-1 mb-2">Champions</h2>
    <div class="flex items-center justify-center gap-3 cursor-pointer" data-team="${champ}">${badge(d.teamMap[champ], 48)}<span class="display text-3xl font-bold">${esc(d.teamMap[champ]?.name)}</span></div></div>` : ""}

  <div class="tiles mt-5">
    <div class="tile"><div class="k">Goals</div><div class="v">${tot.goals}</div><div class="s">in ${tot.played} matches</div></div>
    <div class="tile"><div class="k">Per match</div><div class="v">${tot.perMatch.toFixed(2)}</div><div class="s">goals average</div></div>
    <div class="tile"><div class="k">Top scorer</div><div class="v">${scorers[0]?.goals ?? 0}</div><div class="s">${esc(scorers[0]?.player || "—")}</div></div>
    <div class="tile"><div class="k">Goal fest</div><div class="v">${tot.most?.n ?? 0}</div><div class="s">${tot.most ? esc(`${d.teamMap[tot.most.match.home]?.short || d.teamMap[tot.most.match.home]?.name} v ${d.teamMap[tot.most.match.away]?.short || d.teamMap[tot.most.match.away]?.name}`) : "most in a match"}</div></div>
  </div>

  ${!d.matches.length ? `<div class="mt-5">${empty("🎱", "The draw hasn't happened yet.", d.teams.length ? `${d.teams.length} team(s) waiting in the pot.` : "Teams will appear here once added.")}</div>` : `
  <div class="grid-2 mt-5">
    <div class="card"><h3 class="card-title">✅ Latest results</h3><div class="matches">${results.map((m) => matchRow(m, d)).join("") || `<p class="muted">No results yet.</p>`}</div></div>
    <div class="card"><h3 class="card-title">📅 Coming up</h3><div class="matches">${upcoming.map((m) => matchRow(m, d)).join("") || `<p class="muted">Nothing scheduled.</p>`}</div></div>
  </div>
  <div class="grid-2 mt-5">
    ${["A", "B"].map((g) => `<div class="card"><div class="flex justify-between items-center mb-2"><h3 class="card-title m-0">Group ${g}</h3><a href="#/groups" class="text-sm font-extrabold text-green-700">Full table →</a></div>${table(g, true)}</div>`).join("")}
  </div>`}

  <div class="card mt-5"><h3 class="card-title">⚽ Golden Boot race</h3>${scorerList(scorers.slice(0, 5))}</div>`;
}

function table(g, compact = false) {
  const rows = standings(state.data.teams, state.data.matches, g);
  if (!rows.length) return `<p class="muted">Draw pending.</p>`;
  return `<div class="scroll-x"><table class="tbl">
    <thead><tr><th class="l" colspan="2">Team</th><th>P</th>${compact ? "" : `<th class="hide-sm">W</th><th class="hide-sm">D</th><th class="hide-sm">L</th><th class="hide-sm">GF</th><th class="hide-sm">GA</th>`}<th>GD</th><th>Pts</th>${compact ? "" : `<th class="hide-sm">Form</th>`}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr class="${i < 4 ? "q" : "out"}">
      <td style="width:34px"><span class="pos">${i + 1}</span></td>
      <td class="l"><span class="teamcell" data-team="${r.team.id}">${badge(r.team, 26)}<span class="tname">${esc(r.team.name)}</span></span></td>
      <td>${r.P}</td>
      ${compact ? "" : `<td class="hide-sm">${r.W}</td><td class="hide-sm">${r.D}</td><td class="hide-sm">${r.L}</td><td class="hide-sm">${r.GF}</td><td class="hide-sm">${r.GA}</td>`}
      <td>${r.GD > 0 ? "+" : ""}${r.GD}</td><td class="pts">${r.Pts}</td>
      ${compact ? "" : `<td class="hide-sm"><span class="form">${r.form.slice(-5).map((f) => `<b class="${f}">${f}</b>`).join("")}</span></td>`}
    </tr>`).join("")}</tbody></table></div>`;
}

function viewGroups() {
  const d = state.data;
  if (!d.teams.some((t) => t.group)) return empty("🎱", "The draw hasn't happened yet.", "Groups appear here as soon as the admin shuffles the teams.");
  return `
  <div class="section-head"><h2>Group tables</h2><button class="btn btn-sun btn-sm" id="replayDraw">🎬 Replay the draw</button></div>
  <p class="muted font-bold text-sm mb-4"><span class="pill pill-green">Top 4</span> in each group qualify for the quarter-finals.</p>
  <div class="grid-2">
    ${["A", "B"].map((g) => `<div class="card"><h3 class="card-title">Group ${g}</h3>${table(g)}
      <h4 class="font-extrabold mt-5 mb-2 text-sm uppercase tracking-wide muted">Fixtures</h4>
      <div class="matches">${d.matches.filter((m) => m.stage === "group" && m.group === g).map((m) => matchRow(m, d)).join("")}</div>
    </div>`).join("")}
  </div>`;
}

function viewFixtures() {
  const d = state.data, f = state.fixtureFilter;
  if (!d.matches.length) return empty("📅", "No fixtures yet.", "Fixtures are created right after the draw.");
  let list = d.matches;
  if (f === "A" || f === "B") list = list.filter((m) => m.stage === "group" && m.group === f);
  if (f === "ko") list = list.filter((m) => m.stage !== "group");
  if (f === "results") list = list.filter((m) => m.played);
  if (f === "upcoming") list = list.filter((m) => !m.played);
  const order = { group: 0, qf: 1, sf: 2, final: 3 };
  list = [...list].sort((a, b) => order[a.stage] - order[b.stage] || (a.matchday || 0) - (b.matchday || 0) || (a.leg || 0) - (b.leg || 0) || (a.tie || "").localeCompare(b.tie || "") || (a.group || "").localeCompare(b.group || ""));
  const buckets = {};
  list.forEach((m) => {
    const key = m.stage === "group" ? `Matchday ${m.matchday}` : `${STAGES[m.stage]}${legsFor(d.tournament, m.stage) === 2 ? ` · Leg ${m.leg}` : ""}`;
    (buckets[key] ??= []).push(m);
  });
  const opts = [["all", "All"], ["A", "Group A"], ["B", "Group B"], ["ko", "Knockout"], ["results", "Results"], ["upcoming", "Upcoming"]];
  return `
  <div class="section-head"><h2>Fixtures &amp; results</h2></div>
  <div class="seg mb-5">${opts.map(([k, l]) => `<button data-ff="${k}" class="${f === k ? "on" : ""}">${l}</button>`).join("")}</div>
  ${Object.keys(buckets).length ? Object.entries(buckets).map(([k, ms]) => `<h3 class="display font-semibold text-lg mt-6 mb-3">${esc(k)}</h3><div class="grid-2">${ms.map((m) => matchRow(m, d)).join("")}</div>`).join("") : empty("🙈", "Nothing here.")}`;
}

function tieCard(tie, placeholder) {
  const d = state.data;
  if (!tie) return `<div class="tie placeholder"><div class="row muted">${esc(placeholder?.[0] || "TBD")}</div><div class="row muted">${esc(placeholder?.[1] || "TBD")}</div></div>`;
  const A = d.teamMap[tie.teamA], B = d.teamMap[tie.teamB];
  const twoLegs = tie.legs.length > 1;
  const any = tie.legs.some((l) => l.played);
  const legInfo = twoLegs
    ? tie.legs.map((l) => `<span>L${l.leg}: ${l.played ? `${l.home_goals}-${l.away_goals}` : "—"}</span>`).join("") + `<span>${tie.pens ? `Pens ${tie.pens[0]}-${tie.pens[1]}` : "Agg"}</span>`
    : tie.pens ? `<span>Penalties ${tie.pens[0]}-${tie.pens[1]}</span>` : `<span>${tie.legs[0].played ? "Full time" : esc(tie.code)}</span>`;
  return `<div class="tie" data-tie="${tie.code}">
    <div class="row ${tie.winner === tie.teamA ? "win" : ""}">${badge(A, 26)}<span class="tname">${esc(A?.name)}</span><span class="agg">${any ? tie.aggA : ""}</span></div>
    <div class="row ${tie.winner === tie.teamB ? "win" : ""}">${badge(B, 26)}<span class="tname">${esc(B?.name)}</span><span class="agg">${any ? tie.aggB : ""}</span></div>
    <div class="legs">${legInfo}</div>
  </div>`;
}

function viewKnockout() {
  const d = state.data, t = d.tournament;
  const cross = t.knockout_draw !== "random";
  const ph = {
    qf: cross ? [["Winner A", "4th B"], ["Runner-up B", "3rd A"], ["Winner B", "4th A"], ["Runner-up A", "3rd B"]] : Array(4).fill(["Random draw", "Random draw"]),
    sf: [["Winner QF1", "Winner QF2"], ["Winner QF3", "Winner QF4"]],
    final: [["Winner SF1", "Winner SF2"]],
  };
  const champ = champion(d.matches);
  const col = (stage) => {
    const ties = TIE_ORDER[stage].map((c) => getTie(d.matches, c));
    return `<div class="round"><h3>${STAGES[stage]} <span class="pill pill-sky">${legsLabel(legsFor(t, stage))}</span></h3>
      <div class="ties">${ties.map((tie, i) => tieCard(tie, ph[stage][i])).join("")}</div></div>`;
  };
  return `
  <div class="section-head"><h2>Knockout bracket</h2><span class="pill pill-green">${cross ? "Seeded crossover" : "Random draw"}</span></div>
  ${champ ? `<div class="champion mb-5"><span class="trophy">🏆</span><div class="flex items-center justify-center gap-3 mt-2" data-team="${champ}">${badge(d.teamMap[champ], 44)}<span class="display text-2xl font-bold">${esc(d.teamMap[champ]?.name)}</span></div></div>` : ""}
  <div class="card scroll-x"><div class="bracket">${col("qf")}${col("sf")}${col("final")}</div></div>
  <p class="muted text-sm font-bold mt-3">Level on aggregate? The tie goes to penalties. Tap a tie for match details.</p>`;
}

function scorerList(list) {
  if (!list.length) return `<p class="muted">No goals recorded yet.</p>`;
  return `<div>${list.map((s, i) => `<div class="scorer"><span class="rank">${i + 1}</span>${badge(s.team, 30)}
    <div class="min-w-0"><div class="font-extrabold truncate">${esc(s.player)}</div><div class="text-xs muted font-bold truncate">${esc(s.team?.name)}${s.pens ? ` · ${s.pens} pen` : ""}</div></div>
    <span class="g">${s.goals}</span></div>`).join("")}</div>`;
}

function viewGoals() {
  const d = state.data;
  const tot = tournamentTotals(d);
  const recs = teamRecords(d);
  const k = state.recSort;
  const sorted = [...recs].sort((a, b) => (k === "GA" ? a[k] - b[k] : b[k] - a[k]) || b.GF - a.GF);
  const og = d.goals.filter((g) => g.kind === "own_goal").length;
  const pens = d.goals.filter((g) => g.kind === "penalty").length;
  const th = (key, label, cls = "") => `<th class="sortable ${cls} ${k === key ? "sorted" : ""}" data-sort="${key}">${label}${k === key ? " ▾" : ""}</th>`;
  return `
  <div class="section-head"><h2>Goal scoring records</h2></div>
  <div class="tiles">
    <div class="tile"><div class="k">Total goals</div><div class="v">${tot.goals}</div><div class="s">${tot.perMatch.toFixed(2)} per match</div></div>
    <div class="tile"><div class="k">Penalties</div><div class="v">${pens}</div><div class="s">scored in play</div></div>
    <div class="tile"><div class="k">Own goals</div><div class="v">${og}</div><div class="s">oops!</div></div>
    <div class="tile"><div class="k">Clean sheets</div><div class="v">${recs.reduce((s, r) => s + r.CS, 0)}</div><div class="s">all teams</div></div>
  </div>
  <div class="card mt-5">
    <h3 class="card-title">🏟️ Goals by team <span class="text-xs muted font-bold">(tap a header to sort)</span></h3>
    <div class="scroll-x"><table class="tbl">
      <thead><tr><th class="l">Team</th>${th("P", "P")}${th("GF", "GF")}${th("GA", "GA")}${th("GD", "GD")}${th("avg", "Avg")}${th("CS", "CS", "hide-sm")}<th class="hide-sm">Biggest win</th><th class="l hide-sm">Top scorer</th></tr></thead>
      <tbody>${sorted.map((r) => `<tr>
        <td class="l"><span class="teamcell" data-team="${r.team.id}">${badge(r.team, 26)}<span class="tname">${esc(r.team.name)}</span></span></td>
        <td>${r.P}</td><td class="pts">${r.GF}</td><td>${r.GA}</td><td>${r.GD > 0 ? "+" : ""}${r.GD}</td><td>${r.avg.toFixed(1)}</td><td class="hide-sm">${r.CS}</td>
        <td class="hide-sm">${r.biggestWin ? `${r.biggestWin.gf}-${r.biggestWin.ga} <span class="muted text-xs">v ${esc(d.teamMap[r.biggestWin.vs]?.short || d.teamMap[r.biggestWin.vs]?.name)}</span>` : "—"}</td>
        <td class="l hide-sm">${r.topScorer ? `${esc(r.topScorer.name)} <span class="pill pill-green">${r.topScorer.goals}</span>` : "—"}</td>
      </tr>`).join("")}</tbody></table></div>
  </div>
  <div class="grid-2 mt-5">
    <div class="card"><h3 class="card-title">👟 Top scorers</h3>${scorerList(topScorers(d).slice(0, 15))}</div>
    <div class="card"><h3 class="card-title">📊 Goals by stage</h3>
      <div class="scroll-x"><table class="tbl"><thead><tr><th class="l">Team</th><th>Group</th><th>QF</th><th>SF</th><th>Final</th></tr></thead>
      <tbody>${recs.map((r) => `<tr><td class="l"><span class="teamcell" data-team="${r.team.id}">${badge(r.team, 22)}<span class="tname">${esc(r.team.short || r.team.name)}</span></span></td><td>${r.byStage.group}</td><td>${r.byStage.qf}</td><td>${r.byStage.sf}</td><td>${r.byStage.final}</td></tr>`).join("")}</tbody></table></div>
    </div>
  </div>`;
}

/* ---------- modals ---------- */
function openMatch(id) {
  const m = state.data.matches.find((x) => x.id === id);
  if (m) modal(matchDetailHtml(m, state.data));
}

function openTie(code) {
  const tie = getTie(state.data.matches, code);
  if (!tie) return;
  const m = modal(`<h3 class="display text-xl font-bold mb-3">${STAGES[tie.stage]} · ${code}</h3><div class="matches">${tie.legs.map((l) => matchRow(l, state.data)).join("")}</div>
    ${tie.legs.length > 1 && tie.allPlayed ? `<p class="text-center font-extrabold mt-3">Aggregate ${tie.aggA}–${tie.aggB}${tie.pens ? ` · Pens ${tie.pens[0]}–${tie.pens[1]}` : ""}</p>` : ""}`);
  m.el.querySelectorAll("[data-match]").forEach((el) => el.addEventListener("click", () => openMatch(el.dataset.match)));
}

function openTeam(id) {
  const d = state.data, team = d.teamMap[id];
  if (!team) return;
  const r = teamRecords(d).find((x) => x.team.id === id);
  const goals = d.goals.filter((g) => g.team === id);
  const matches = d.matches.filter((m) => m.home === id || m.away === id);
  const scorers = Object.entries(r.scorers).sort((a, b) => b[1] - a[1]);
  const m = modal(`
    <div class="flex items-center gap-3 mb-4">${badge(team, 56)}<div><h3 class="display text-2xl font-bold m-0">${esc(team.name)}</h3><span class="pill pill-green">Group ${esc(team.group || "—")}</span></div></div>
    <div class="tiles" style="grid-template-columns:repeat(4,1fr)">
      <div class="tile"><div class="k">GF</div><div class="v">${r.GF}</div></div>
      <div class="tile"><div class="k">GA</div><div class="v">${r.GA}</div></div>
      <div class="tile"><div class="k">W-D-L</div><div class="v" style="font-size:1.3rem">${r.W}-${r.D}-${r.L}</div></div>
      <div class="tile"><div class="k">CS</div><div class="v">${r.CS}</div></div>
    </div>
    <h4 class="font-extrabold mt-5 mb-2">Scorers</h4>
    ${scorers.length ? scorers.map(([n, c]) => `<div class="scorer"><span class="font-extrabold">${esc(n)}</span><span class="g">${c}</span></div>`).join("") : `<p class="muted">No scorer records yet.</p>`}
    ${goals.some((g) => g.kind === "own_goal") ? `<p class="text-xs muted font-bold mt-1">+ ${goals.filter((g) => g.kind === "own_goal").length} own goal(s) in their favour</p>` : ""}
    <h4 class="font-extrabold mt-5 mb-2">Matches</h4>
    <div class="matches">${matches.map((x) => matchRow(x, d)).join("") || `<p class="muted">No matches yet.</p>`}</div>`, { wide: true });
  m.el.querySelectorAll("[data-match]").forEach((el) => el.addEventListener("click", () => openMatch(el.dataset.match)));
}

function replayDraw() {
  const order = state.data.teams.filter((t) => t.group).sort((a, b) => a.draw_order - b.draw_order);
  const m = modal(`<h3 class="display text-2xl font-bold mb-1">🎬 The Draw</h3><p class="muted font-bold text-sm mb-4">10 teams, 2 groups — here's how it went down.</p><div id="drawBox"></div>`, { wide: true });
  drawAnimation(m.el.querySelector("#drawBox"), order, { speed: 700 });
}

boot();
