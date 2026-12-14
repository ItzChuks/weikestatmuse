// Shared UI pieces: modal, toast, match row, animated draw
import { esc, badge, fmtDate, STAGES, shuffle } from "./core.js";

export function modal(html, { wide = false, onClose } = {}) {
  const wrap = document.createElement("div");
  wrap.className = "modal-wrap";
  wrap.innerHTML = `<div class="modal ${wide ? "modal-wide" : ""}" role="dialog" aria-modal="true">
      <button class="modal-x" aria-label="Close">✕</button>
      <div class="modal-body">${html}</div>
    </div>`;
  document.body.appendChild(wrap);
  document.body.classList.add("no-scroll");
  const close = () => {
    wrap.remove();
    if (!document.querySelector(".modal-wrap")) document.body.classList.remove("no-scroll");
    document.removeEventListener("keydown", onKey);
    onClose?.();
  };
  const onKey = (e) => e.key === "Escape" && close();
  document.addEventListener("keydown", onKey);
  wrap.addEventListener("click", (e) => { if (e.target === wrap || e.target.closest(".modal-x")) close(); });
  return { el: wrap.querySelector(".modal-body"), close };
}

export function toast(msg, type = "ok") {
  let box = document.getElementById("toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    document.body.appendChild(box);
  }
  const t = document.createElement("div");
  t.className = `toast toast-${type}`;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.classList.add("out"), 2600);
  setTimeout(() => t.remove(), 3000);
}

export function matchMeta(m) {
  if (m.stage === "group") return `Matchday ${m.matchday} · Group ${m.group}`;
  const leg = m.leg ? ` · Leg ${m.leg}` : "";
  return `${STAGES[m.stage]} · ${m.tie}${leg}`;
}

export function matchRow(m, data, { showMeta = true, singleLeg = false } = {}) {
  const h = data.teamMap[m.home], a = data.teamMap[m.away];
  const hg = m.home_goals || 0, ag = m.away_goals || 0;
  const hw = m.played && hg > ag, aw = m.played && ag > hg;
  const pens = m.played && (m.home_pens || m.away_pens) ? `<span class="pill pill-sun">Pens ${m.home_pens}–${m.away_pens}</span>` : "";
  const center = m.played
    ? `<span class="score">${hg}<i>–</i>${ag}</span>`
    : `<span class="vs">${m.kickoff ? new Date(m.kickoff.replace(" ", "T")).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "vs"}</span>`;
  const foot = m.played
    ? `<span class="pill pill-green">FT</span>${pens}`
    : `<span class="muted">${m.kickoff ? esc(fmtDate(m.kickoff)) : "Date TBC"}${m.venue ? " · " + esc(m.venue) : ""}</span>`;
  return `<button class="match" data-match="${m.id}">
    ${showMeta ? `<div class="match-meta">${esc(matchMeta(m))}</div>` : ""}
    <div class="match-line">
      <span class="team home ${hw ? "win" : ""}"><span class="tname">${esc(h?.name || "TBD")}</span>${badge(h, 30)}</span>
      ${center}
      <span class="team away ${aw ? "win" : ""}">${badge(a, 30)}<span class="tname">${esc(a?.name || "TBD")}</span></span>
    </div>
    <div class="match-foot">${foot}</div>
  </button>`;
}

export function matchDetailHtml(m, data) {
  const h = data.teamMap[m.home], a = data.teamMap[m.away];
  const goals = data.goals.filter((g) => g.match === m.id).sort((x, y) => (x.minute || 0) - (y.minute || 0));
  const line = (g) => {
    const tag = g.kind === "penalty" ? " (pen)" : g.kind === "own_goal" ? " (OG)" : "";
    return `<div class="goal-line ${g.team === m.home ? "left" : "right"}"><span class="min">${g.minute ? g.minute + "'" : ""}</span> ⚽ ${esc(g.player)}${tag}</div>`;
  };
  return `<div class="match-detail">
    <div class="muted text-center text-sm mb-2">${esc(matchMeta(m))}</div>
    <div class="md-head">
      <div class="md-team">${badge(h, 64)}<b>${esc(h?.name)}</b></div>
      <div class="md-score">${m.played ? `${m.home_goals || 0}<i>–</i>${m.away_goals || 0}` : "vs"}</div>
      <div class="md-team">${badge(a, 64)}<b>${esc(a?.name)}</b></div>
    </div>
    ${m.played && (m.home_pens || m.away_pens) ? `<p class="text-center font-bold">Penalties ${m.home_pens}–${m.away_pens}</p>` : ""}
    <p class="text-center muted text-sm">${m.played ? "Full time" : esc(fmtDate(m.kickoff) || "Date TBC")}${m.venue ? " · " + esc(m.venue) : ""}</p>
    <div class="goal-list">${goals.length ? goals.map(line).join("") : `<p class="muted text-center">${m.played ? "No scorer details uploaded yet." : "Not played yet."}</p>`}</div>
  </div>`;
}

/* -------- Animated shuffle / draw --------
   root: element; order: teams in reveal order, each with .group set */
export function drawAnimation(root, order, { speed = 650 } = {}) {
  const chip = (t) => `<div class="chip" data-id="${t.id}">${badge(t, 26)}<span>${esc(t.name)}</span></div>`;
  root.innerHTML = `<div class="draw-stage">
      <div class="pot"><div class="pot-title">🎱 The Pot</div><div class="pot-chips">${shuffle(order).map(chip).join("")}</div></div>
      <div class="draw-groups">
        ${["A", "B"].map((g) => `<div class="draw-group g${g}"><h4>Group ${g}</h4><div class="slots" data-g="${g}">${Array(5).fill('<div class="slot"></div>').join("")}</div></div>`).join("")}
      </div>
    </div>`;
  const potEl = root.querySelector(".pot");
  const potChips = root.querySelector(".pot-chips");
  potEl.classList.add("shaking");
  return new Promise((resolve) => {
    let mixes = 0;
    const mix = setInterval(() => {
      [...potChips.children].sort(() => Math.random() - 0.5).forEach((c) => potChips.appendChild(c));
      if (++mixes > 5) {
        clearInterval(mix);
        potEl.classList.remove("shaking");
        let i = 0;
        const next = () => {
          if (i >= order.length) return resolve();
          const t = order[i++];
          const c = potChips.querySelector(`[data-id="${t.id}"]`);
          c?.classList.add("picked");
          setTimeout(() => {
            c?.remove();
            const slot = root.querySelector(`.slots[data-g="${t.group}"] .slot:not(.filled)`);
            if (slot) {
              slot.classList.add("filled");
              slot.innerHTML = chip(t);
            }
            setTimeout(next, speed * 0.55);
          }, speed * 0.45);
        };
        next();
      }
    }, 180);
  });
}
