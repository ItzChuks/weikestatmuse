// Weike Stat Muse — shared data + tournament logic (used by public site and admin)
import PocketBase from "./pocketbase.es.mjs";
import { PB_URL } from "./config.js";

export const pb = new PocketBase(PB_URL);
pb.autoCancellation(false);

export const STAGES = { group: "Group stage", qf: "Quarter-finals", sf: "Semi-finals", final: "Final" };
export const TIE_ORDER = { qf: ["QF1", "QF2", "QF3", "QF4"], sf: ["SF1", "SF2"], final: ["F"] };

/* ---------------- data loading ---------------- */

export async function listTournaments() {
  return pb.collection("tournaments").getFullList({ sort: "-active,-created" });
}

export async function loadTournamentData(tid) {
  const f = pb.filter("tournament = {:t}", { t: tid });
  const [tournament, teams, matches, goals] = await Promise.all([
    pb.collection("tournaments").getOne(tid),
    pb.collection("teams").getFullList({ filter: f, sort: "draw_order,name" }),
    pb.collection("matches").getFullList({ filter: f, sort: "matchday,tie,leg,created" }),
    pb.collection("goals").getFullList({ filter: f, sort: "minute,created" }),
  ]);
  const teamMap = Object.fromEntries(teams.map((t) => [t.id, t]));
  return { tournament, teams, teamMap, matches, goals };
}

/* ---------------- helpers ---------------- */

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function initials(name = "") {
  const parts = name.trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 3)).toUpperCase();
}

const PALETTE = ["#16a34a", "#2563eb", "#dc2626", "#d97706", "#7c3aed", "#db2777", "#0891b2", "#65a30d", "#ea580c", "#4f46e5"];
export function teamColor(team, i = 0) {
  return team?.color || PALETTE[i % PALETTE.length];
}

export function logoUrl(team, thumb = "100x100") {
  if (!team?.logo) return "";
  return pb.files.getURL(team, team.logo, { thumb });
}

export function badge(team, size = 32) {
  if (!team) return `<span class="badge" style="width:${size}px;height:${size}px;background:#cbd5e1">?</span>`;
  const url = logoUrl(team);
  if (url) return `<img class="badge-img" src="${url}" alt="" style="width:${size}px;height:${size}px">`;
  const fs = Math.round(size * 0.36);
  return `<span class="badge" style="width:${size}px;height:${size}px;font-size:${fs}px;background:${esc(teamColor(team))}">${esc(team.short || initials(team.name))}</span>`;
}

export function fmtDate(d) {
  if (!d) return "";
  const dt = new Date(d.replace(" ", "T"));
  if (isNaN(dt)) return "";
  return dt.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function legsFor(tournament, stage) {
  if (stage === "group") return tournament.group_legs === "two" ? 2 : 1;
  if (stage === "final") return tournament.final_legs === "two" ? 2 : 1;
  return tournament.knockout_legs === "two" ? 2 : 1;
}

/* ---------------- fixtures ---------------- */

// circle-method round robin; returns rounds of [home, away]
export function roundRobin(ids) {
  const list = [...ids];
  if (list.length % 2) list.push(null);
  const n = list.length;
  const rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      const a = list[i], b = list[n - 1 - i];
      if (a && b) pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    list.splice(1, 0, list.pop()); // rotate, first stays fixed
  }
  return rounds;
}

// builds group-stage match payloads for both groups
export function buildGroupFixtures(tournament, teams) {
  const legs = legsFor(tournament, "group");
  const out = [];
  for (const g of ["A", "B"]) {
    const ids = teams.filter((t) => t.group === g).sort((a, b) => a.draw_order - b.draw_order).map((t) => t.id);
    const rounds = roundRobin(ids);
    rounds.forEach((pairs, r) => {
      pairs.forEach(([h, a]) => {
        out.push({ tournament: tournament.id, stage: "group", group: g, matchday: r + 1, leg: 1, home: h, away: a, played: false });
        if (legs === 2) out.push({ tournament: tournament.id, stage: "group", group: g, matchday: r + 1 + rounds.length, leg: 2, home: a, away: h, played: false });
      });
    });
  }
  return out;
}

/* ---------------- standings ---------------- */

export function standings(teams, matches, group) {
  const rows = {};
  teams.filter((t) => t.group === group).forEach((t) => {
    rows[t.id] = { team: t, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, GD: 0, Pts: 0, form: [] };
  });
  matches
    .filter((m) => m.stage === "group" && m.group === group && m.played)
    .sort((a, b) => a.matchday - b.matchday)
    .forEach((m) => {
      const h = rows[m.home], a = rows[m.away];
      if (!h || !a) return;
      const hg = m.home_goals || 0, ag = m.away_goals || 0;
      h.P++; a.P++;
      h.GF += hg; h.GA += ag; a.GF += ag; a.GA += hg;
      if (hg > ag) { h.W++; a.L++; h.Pts += 3; h.form.push("W"); a.form.push("L"); }
      else if (hg < ag) { a.W++; h.L++; a.Pts += 3; a.form.push("W"); h.form.push("L"); }
      else { h.D++; a.D++; h.Pts++; a.Pts++; h.form.push("D"); a.form.push("D"); }
    });
  const list = Object.values(rows);
  list.forEach((r) => (r.GD = r.GF - r.GA));
  list.sort((x, y) => y.Pts - x.Pts || y.GD - x.GD || y.GF - x.GF || y.W - x.W || x.team.name.localeCompare(y.team.name));
  return list;
}

export function groupStageComplete(matches) {
  const g = matches.filter((m) => m.stage === "group");
  return g.length > 0 && g.every((m) => m.played);
}

/* ---------------- knockout ---------------- */

// Summarise a two-team tie (1 or 2 legs). teamA = the higher seed.
export function getTie(matches, code) {
  const legs = matches.filter((m) => m.tie === code).sort((a, b) => a.leg - b.leg);
  if (!legs.length) return null;
  const last = legs[legs.length - 1];
  const teamA = last.home, teamB = last.away; // higher seed hosts the deciding / single leg
  let aggA = 0, aggB = 0;
  legs.forEach((m) => {
    if (!m.played) return;
    if (m.home === teamA) { aggA += m.home_goals || 0; aggB += m.away_goals || 0; }
    else { aggA += m.away_goals || 0; aggB += m.home_goals || 0; }
  });
  const allPlayed = legs.every((m) => m.played);
  let winner = null, pens = null;
  if (allPlayed) {
    if (aggA > aggB) winner = teamA;
    else if (aggB > aggA) winner = teamB;
    else if (last.home_pens != null && last.away_pens != null && (last.home_pens || last.away_pens) && last.home_pens !== last.away_pens) {
      pens = [last.home_pens, last.away_pens];
      winner = last.home_pens > last.away_pens ? teamA : teamB;
    }
  }
  return { code, stage: last.stage, legs, teamA, teamB, aggA, aggB, allPlayed, winner, pens, needsPens: allPlayed && !winner };
}

export function stageTies(matches, stage) {
  return TIE_ORDER[stage].map((c) => getTie(matches, c)).filter(Boolean);
}

function tieMatches(tid, stage, code, high, low, legs) {
  if (legs === 1) return [{ tournament: tid, stage, tie: code, leg: 1, home: high, away: low, played: false }];
  return [
    { tournament: tid, stage, tie: code, leg: 1, home: low, away: high, played: false },
    { tournament: tid, stage, tie: code, leg: 2, home: high, away: low, played: false },
  ];
}

// What the admin can generate next
export function nextStep(data) {
  const { matches, teams } = data;
  const has = (s) => matches.some((m) => m.stage === s);
  if (teams.length !== 10) return { stage: null, ready: false, msg: `Add exactly 10 teams (you have ${teams.length}).` };
  if (!has("group")) return { stage: null, ready: false, msg: "Run the draw to create group fixtures." };
  if (!has("qf")) {
    const left = matches.filter((m) => m.stage === "group" && !m.played).length;
    return { stage: "qf", ready: left === 0, msg: left ? `${left} group match(es) still to play.` : "Group stage done — ready for quarter-finals." };
  }
  for (const [stage, prev] of [["sf", "qf"], ["final", "sf"]]) {
    if (!has(stage)) {
      const ties = stageTies(matches, prev);
      const open = ties.filter((t) => !t.winner).length;
      return { stage, ready: open === 0, msg: open ? `${open} ${STAGES[prev].toLowerCase()} tie(s) undecided.` : `Ready for ${STAGES[stage].toLowerCase()}.` };
    }
  }
  const f = getTie(matches, "F");
  return { stage: null, ready: false, msg: f?.winner ? "Tournament complete. 🏆" : "Final in progress." };
}

export function buildKnockout(data, stage) {
  const { tournament, teams, matches } = data;
  const tid = tournament.id, legs = legsFor(tournament, stage);
  const out = [];
  if (stage === "qf") {
    const A = standings(teams, matches, "A").map((r) => r.team.id);
    const B = standings(teams, matches, "B").map((r) => r.team.id);
    let pairs;
    if (tournament.knockout_draw === "random") {
      const q = shuffle([...A.slice(0, 4), ...B.slice(0, 4)]);
      pairs = [[q[0], q[1]], [q[2], q[3]], [q[4], q[5]], [q[6], q[7]]];
    } else {
      // crossover; group winners/runners-up kept on opposite halves
      pairs = [[A[0], B[3]], [B[1], A[2]], [B[0], A[3]], [A[1], B[2]]];
    }
    pairs.forEach(([h, l], i) => out.push(...tieMatches(tid, "qf", `QF${i + 1}`, h, l, legs)));
  } else if (stage === "sf") {
    const w = TIE_ORDER.qf.map((c) => getTie(matches, c).winner);
    out.push(...tieMatches(tid, "sf", "SF1", w[0], w[1], legs));
    out.push(...tieMatches(tid, "sf", "SF2", w[2], w[3], legs));
  } else if (stage === "final") {
    const w = TIE_ORDER.sf.map((c) => getTie(matches, c).winner);
    out.push(...tieMatches(tid, "final", "F", w[0], w[1], legs));
  }
  return out;
}

export function champion(matches) {
  return getTie(matches, "F")?.winner || null;
}

/* ---------------- goal records ---------------- */

export function teamRecords(data) {
  const { teams, matches, goals } = data;
  const rec = Object.fromEntries(teams.map((t) => [t.id, {
    team: t, P: 0, GF: 0, GA: 0, CS: 0, FTS: 0, W: 0, D: 0, L: 0, biggestWin: null, byStage: { group: 0, qf: 0, sf: 0, final: 0 }, scorers: {},
  }]));
  matches.filter((m) => m.played).forEach((m) => {
    for (const [me, op, gf, ga] of [[m.home, m.away, m.home_goals || 0, m.away_goals || 0], [m.away, m.home, m.away_goals || 0, m.home_goals || 0]]) {
      const r = rec[me];
      if (!r) continue;
      r.P++; r.GF += gf; r.GA += ga; r.byStage[m.stage] += gf;
      if (ga === 0) r.CS++;
      if (gf === 0) r.FTS++;
      if (gf > ga) { r.W++; if (!r.biggestWin || gf - ga > r.biggestWin.margin || (gf - ga === r.biggestWin.margin && gf > r.biggestWin.gf)) r.biggestWin = { margin: gf - ga, gf, ga, vs: op, match: m.id }; }
      else if (gf === ga) r.D++; else r.L++;
    }
  });
  goals.forEach((g) => {
    const r = rec[g.team];
    if (!r || g.kind === "own_goal") return;
    r.scorers[g.player] = (r.scorers[g.player] || 0) + 1;
  });
  return Object.values(rec).map((r) => {
    const top = Object.entries(r.scorers).sort((a, b) => b[1] - a[1])[0];
    return { ...r, GD: r.GF - r.GA, avg: r.P ? r.GF / r.P : 0, topScorer: top ? { name: top[0], goals: top[1] } : null };
  }).sort((a, b) => b.GF - a.GF || b.GD - a.GD || a.team.name.localeCompare(b.team.name));
}

export function topScorers(data) {
  const map = {};
  data.goals.forEach((g) => {
    if (g.kind === "own_goal") return;
    const key = g.player.trim().toLowerCase() + "|" + g.team;
    map[key] ??= { player: g.player.trim(), team: data.teamMap[g.team], goals: 0, pens: 0 };
    map[key].goals++;
    if (g.kind === "penalty") map[key].pens++;
  });
  return Object.values(map).sort((a, b) => b.goals - a.goals || a.pens - b.pens || a.player.localeCompare(b.player));
}

export function tournamentTotals(data) {
  const played = data.matches.filter((m) => m.played);
  const total = played.reduce((s, m) => s + (m.home_goals || 0) + (m.away_goals || 0), 0);
  let most = null;
  played.forEach((m) => {
    const n = (m.home_goals || 0) + (m.away_goals || 0);
    if (!most || n > most.n) most = { n, match: m };
  });
  return { played: played.length, total: data.matches.length, goals: total, perMatch: played.length ? total / played.length : 0, most };
}
