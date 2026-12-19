// MONSUN POST — DOM screens (hangar, mission board), flight HUD,
// cockpit instrument panel and the two maps. Reads state, never owns it.
import { AIRFIELDS, AIRCRAFT, SORTIES, REFITS, FEATS, RANKS, PARTS,
  fieldById, distKm } from "./data.js";

const $ = id => document.getElementById(id);
export const el = {};
["hangar","board","hud","cockpit","debrief","brand","planeList","refitList",
 "featGrid","careerBox","logBox","creditLabel","sortieList","planBox",
 "objRoute","objStage","window","windowTime","hdgVal","windLabel","spdVal",
 "thrVal","altVal","vsVal","sysRows","fuelBar","fuelVal","toast",
 "minimapLabel","debGrade","debTitle","debRows","pauseTag"]
  .forEach(id => el[id] = $(id));

export function show(screen) {
  for (const id of ["hangar", "board", "hud", "cockpit", "debrief"])
    el[id].classList.add("hidden");
  if (screen) el[screen].classList.remove("hidden");
  el.brand.style.display = screen === "hud" ? "none" : "";
}

export function toast(text, ms = 2400) {
  el.toast.textContent = text;
  el.toast.style.opacity = 1;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.toast.style.opacity = 0, ms);
}

// ---------------- hangar ----------------
export function renderHangar(save, onPickPlane, onBuyRefit) {
  el.creditLabel.textContent = save.credits.toLocaleString() + " cr";
  el.planeList.innerHTML = "";
  for (const p of AIRCRAFT) {
    const locked = save.creditsEarned < p.unlock && !save.ownedPlanes.includes(p.id);
    const card = document.createElement("div");
    card.className = "plane-card" + (save.planeId === p.id ? " sel" : "");
    const stats = [["SPEED", p.speed, 180, p.speed + " kt"], ["CLIMB", p.climb, 100, p.climb],
      ["FUEL", p.fuel, 180, p.fuel], ["CARGO", p.cargo, 6, p.cargo + " sacks"],
      ["HANDLING", p.handling, 100, p.handling]];
    card.innerHTML = `<h3>${p.name} <small>${p.role}</small></h3><p>${p.blurb}</p>` +
      stats.map(([l, v, m, t]) =>
        `<div class="stat"><label>${l}</label><div class="bar"><i style="width:${v / m * 100}%"></i></div><b>${t}</b></div>`).join("") +
      (locked ? `<p style="color:#fca5a5;font-weight:800">LOCKED — earn ${p.unlock.toLocaleString()} cr total to unlock</p>`
              : save.planeId === p.id ? `<p style="color:#ffd60a;font-weight:900">✓ SELECTED FOR THE SEASON</p>` : "");
    if (!locked) card.onclick = () => onPickPlane(p.id);
    el.planeList.appendChild(card);
  }
  el.refitList.innerHTML = "";
  for (const r of REFITS) {
    const owned = save.refits.includes(r.id);
    const row = document.createElement("div");
    row.className = "refit";
    row.innerHTML = `<span><b>${r.name}</b><small>${r.fx}</small></span>`;
    const btn = document.createElement("button");
    btn.className = "buy";
    btn.textContent = owned ? "FITTED ✓" : r.cost + " cr";
    btn.disabled = owned || save.credits < r.cost;
    btn.onclick = () => onBuyRefit(r.id);
    row.appendChild(btn);
    el.refitList.appendChild(row);
  }
  el.featGrid.innerHTML = FEATS.map(f =>
    `<div class="feat ${save.feats.includes(f.id) ? "on" : ""}">${save.feats.includes(f.id) ? "★" : "☆"} ${f.name}<small>${f.how}</small></div>`).join("");
  const done = save.completed.length;
  const rank = [...RANKS].reverse().find(r => done >= r.at);
  const next = RANKS.find(r => done < r.at);
  el.careerBox.innerHTML = [
    ["Career rank", rank.name],
    ["Sorties complete", done + " / 14"],
    ["Credits", save.credits.toLocaleString() + " cr"],
    ["Lifetime earned", save.creditsEarned.toLocaleString() + " cr"],
    ["Feats earned", save.feats.length + " / 24"],
    ["Refits fitted", save.refits.length + " / 20"],
    ["Airfields visited", save.visited.length + " / 7"],
    ["Next rank", next ? `${next.name} at ${next.at} sorties` : "TOP OF THE LADDER"],
  ].map(([k, v]) => `<div class="career-row"><span>${k}</span><b>${v}</b></div>`).join("");
  el.logBox.innerHTML = save.log.length
    ? save.log.slice(-14).reverse().map(l => `<div class="log-line">${l}</div>`).join("")
    : `<div class="log-line">No flights yet this season. The mail is waiting, pilot.</div>`;
}

// ---------------- mission board ----------------
export function renderBoard(save, sel, onPick) {
  el.sortieList.innerHTML = "";
  SORTIES.forEach((s, i) => {
    const done = save.completed.includes(i);
    const card = document.createElement("div");
    card.className = "sortie" + (i === sel ? " sel" : "");
    const tags = [`<span class="tag ${s.kind}">${s.kind.toUpperCase()}</span>`,
      done ? `<span class="tag done">DONE ✓</span>` : ""].join("");
    card.innerHTML =
      `<h3>${i + 1}. ${fieldById(s.from).name} → ${fieldById(s.to).name}` +
      `<span class="pay">${s.pay} cr</span></h3>` +
      `<p>${tags}<b>${s.cargo}</b><br>${s.brief}<br>` +
      `${s.rings} rings · wind ${s.wind} kt · window ${Math.floor(s.window / 60)}:${String(s.window % 60).padStart(2, "0")} · 3 stages</p>`;
    card.onclick = () => onPick(i);
    el.sortieList.appendChild(card);
  });
  renderPlanner(save, sel);
}

export function sortiePlan(save, idx) {
  const s = SORTIES[idx];
  const plane = AIRCRAFT.find(p => p.id === save.planeId);
  const from = fieldById(s.from), to = fieldById(s.to);
  const km = distKm(from, to);
  const econ = save.refits.includes("winglets") ? 0.82 : 1;
  const tank = plane.fuel + (save.refits.includes("tank") ? 35 : 0);
  const burn = Math.round(km * 0.16 * econ * (1 + s.wind / 220));
  return { s, plane, from, to, km, tank, burn,
    reserve: tank - burn, etaMin: Math.round(km / (plane.speed * 1.852) * 60) };
}

export function renderPlanner(save, idx) {
  const p = sortiePlan(save, idx);
  const rows = [
    ["Aircraft", p.plane.name],
    ["Route", `${p.from.name} → ${p.to.name}`],
    ["Distance", p.km + " km"],
    ["Cruise / ETA", `${p.plane.speed} kt · ~${p.etaMin} min`],
    ["Fuel aboard", p.tank + " units"],
    ["Planned burn", p.burn + " units"],
    ["Reserve at landing", p.reserve + " units"],
    ["Wind", p.s.wind + " kt crosswind"],
    ["Monsoon window", Math.floor(p.s.window / 60) + ":" + String(p.s.window % 60).padStart(2, "0")],
    ["Pay (push = ×2)", p.s.pay + " cr"],
  ];
  el.planBox.innerHTML = rows.map(([k, v]) => {
    let cls = "";
    if (k.startsWith("Reserve")) cls = p.reserve < 12 ? "warn" : "good";
    return `<div class="plan-row"><span>${k}</span><b class="${cls}">${v}</b></div>`;
  }).join("") +
  (p.reserve < 12 ? `<p class="warn" style="font-size:13px;font-weight:800;margin-top:8px">
     ⚠ Tight reserve — fit Long-range tanks or pick a thriftier aircraft.</p>` : "");
}

// world -> map canvas transform shared by board map + minimap
function projector(w, h) {
  const xs = AIRFIELDS.map(f => f.x), zs = AIRFIELDS.map(f => f.z);
  const minX = Math.min(...xs) - 260, maxX = Math.max(...xs) + 260;
  const minZ = Math.min(...zs) - 260, maxZ = Math.max(...zs) + 260;
  const k = Math.min(w / (maxX - minX), h / (maxZ - minZ));
  return (x, z) => [w / 2 + (x - (minX + maxX) / 2) * k,
                    h / 2 + (z - (minZ + maxZ) / 2) * k];
}

export function drawBoardMap(canvas, selIdx, fronts, t) {
  const g = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const P = projector(W, H);
  const sea = g.createLinearGradient(0, 0, 0, H);
  sea.addColorStop(0, "#0d4266"); sea.addColorStop(1, "#082f4a");
  g.fillStyle = sea; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(125,211,252,.14)"; g.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    g.beginPath(); g.moveTo(W * i / 8, 0); g.lineTo(W * i / 8, H); g.stroke();
    g.beginPath(); g.moveTo(0, H * i / 8); g.lineTo(W, H * i / 8); g.stroke();
  }
  // storm fronts as red bands
  for (const fr of fronts) {
    const [x, y] = P(fr.grp.position.x, fr.grp.position.z);
    g.save(); g.translate(x, y); g.rotate(-fr.rot);
    const fg = g.createLinearGradient(-90, 0, 90, 0);
    fg.addColorStop(0, "rgba(220,38,38,0)");
    fg.addColorStop(0.5, "rgba(220,38,38,.34)");
    fg.addColorStop(1, "rgba(220,38,38,0)");
    g.fillStyle = fg; g.fillRect(-52, -230, 104, 460);
    g.fillStyle = "#fca5a5"; g.font = "900 13px Arial"; g.textAlign = "center";
    g.fillText(fr.name, 0, -196);
    g.restore();
  }
  // all routes faint, selected route bright with rings
  g.lineWidth = 1.4;
  for (const s of SORTIES) {
    const [x1, y1] = P(fieldById(s.from).x, fieldById(s.from).z);
    const [x2, y2] = P(fieldById(s.to).x, fieldById(s.to).z);
    g.strokeStyle = "rgba(186,230,253,.16)";
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  const s = SORTIES[selIdx];
  const [ax, ay] = P(fieldById(s.from).x, fieldById(s.from).z);
  const [bx, by] = P(fieldById(s.to).x, fieldById(s.to).z);
  g.strokeStyle = "#ffd60a"; g.lineWidth = 3.4; g.setLineDash([9, 6]);
  g.lineDashOffset = -t * 26;
  g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
  g.setLineDash([]);
  for (let i = 0; i < s.rings; i++) {
    const tt = (i + 1) / (s.rings + 1);
    g.strokeStyle = "#38bdf8"; g.lineWidth = 2.6;
    g.beginPath();
    g.arc(ax + (bx - ax) * tt, ay + (by - ay) * tt, 7.5, 0, 7);
    g.stroke();
  }
  for (const f of AIRFIELDS) {
    const [x, y] = P(f.x, f.z);
    g.fillStyle = "#2e8b57";
    g.beginPath(); g.arc(x, y, 17, 0, 7); g.fill();
    g.fillStyle = "#e8d29a";
    g.beginPath(); g.arc(x, y, 17, 0.4, 2.4); g.lineTo(x, y); g.fill();
    g.fillStyle = "#fff"; g.font = "900 14px Arial"; g.textAlign = "center";
    g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = 5;
    g.fillText(f.name, x, y - 24);
    g.shadowBlur = 0;
    g.fillStyle = "#ffd60a";
    g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
  }
  g.fillStyle = "#bae6fd"; g.font = "800 13px Arial"; g.textAlign = "left";
  g.fillText("BANDA SEA · MONSOON SEASON CHART", 12, H - 12);
}

// ---------------- flight HUD ----------------
export function buildSysRows() {
  el.sysRows.innerHTML = PARTS.map(p =>
    `<div class="sys"><label>${p}</label><div class="bar"><i id="part-${p}" style="width:100%"></i></div><b id="partv-${p}">100%</b></div>`).join("");
}

export function updateHud(st) {
  el.spdVal.textContent = Math.round(st.speedKt);
  el.thrVal.textContent = Math.round(st.throttle * 100) + "%";
  el.altVal.textContent = Math.max(0, Math.round(st.altFt)).toLocaleString();
  el.vsVal.textContent = (st.vsFpm >= 0 ? "+" : "") + Math.round(st.vsFpm / 10) * 10;
  const hdg = ((Math.round(st.headingDeg) % 360) + 360) % 360;
  el.hdgVal.textContent = String(hdg).padStart(3, "0");
  drawCompass(hdg, st.targetHdg);
  for (const p of PARTS) {
    const v = Math.max(0, Math.round(st.damage[p]));
    const bar = document.getElementById("part-" + p);
    if (bar) {
      bar.style.width = v + "%";
      bar.className = v < 35 ? "low" : v < 65 ? "mid" : "";
      document.getElementById("partv-" + p).textContent = v + "%";
    }
  }
  const fp = Math.max(0, st.fuel / st.fuelMax * 100);
  el.fuelBar.style.width = fp + "%";
  el.fuelVal.textContent = Math.round(fp) + "%";
  el.objRoute.textContent = st.routeLabel;
  el.objStage.innerHTML = st.stageLabel;
  el.windLabel.textContent = st.windLabel;
  if (st.windowLeft === null) {
    el.window.style.display = "none";
  } else {
    el.window.style.display = "";
    const w = Math.max(0, st.windowLeft);
    el.windowTime.textContent = st.windowLeft < 0
      ? "CLOSED — PUSH OR DIVERT"
      : Math.floor(w / 60) + ":" + String(Math.floor(w % 60)).padStart(2, "0");
    el.window.classList.toggle("danger", st.windowLeft < 45);
  }
}

function drawCompass(hdg, targetHdg) {
  const c = document.getElementById("compassStrip");
  const g = c.getContext("2d");
  g.clearRect(0, 0, c.width, c.height);
  g.font = "900 13px Arial"; g.textAlign = "center";
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((hdg + d) % 360 + 360) % 360;
    const x = c.width / 2 + d * 2;
    g.fillStyle = names[deg] ? "#ffd60a" : "#7dd3fc";
    g.fillText(names[deg] || String(Math.round(deg / 10)), x, 15);
    g.fillRect(x - 1, 19, 2, 6);
  }
  if (targetHdg !== null && targetHdg !== undefined) {
    let rel = ((targetHdg - hdg + 540) % 360) - 180;
    rel = Math.max(-58, Math.min(58, rel));
    g.fillStyle = "#22ff88";
    const x = c.width / 2 + rel * 2;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x - 6, 9); g.lineTo(x + 6, 9); g.fill();
  }
  g.fillStyle = "#fff";
  g.fillRect(c.width / 2 - 1, 0, 2, 26);
}

export function drawMinimap(canvas, st, fronts) {
  const g = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const P = projector(W, H);
  g.fillStyle = "#0a2e47"; g.fillRect(0, 0, W, H);
  for (const fr of fronts) {
    const [x, y] = P(fr.grp.position.x, fr.grp.position.z);
    g.save(); g.translate(x, y); g.rotate(-fr.rot);
    g.fillStyle = "rgba(220,38,38,.42)";
    g.fillRect(-22, -95, 44, 190);
    g.restore();
  }
  if (st.route) {
    const [x1, y1] = P(st.route.from.x, st.route.from.z);
    const [x2, y2] = P(st.route.to.x, st.route.to.z);
    g.strokeStyle = "#ffd60a"; g.lineWidth = 2; g.setLineDash([5, 4]);
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.setLineDash([]);
  }
  for (const f of AIRFIELDS) {
    const [x, y] = P(f.x, f.z);
    g.fillStyle = st.route && f.id === st.route.to.id ? "#ffd60a" : "#4ade80";
    g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill();
  }
  for (const r of st.rings || []) {
    const [x, y] = P(r.pos.x, r.pos.z);
    g.strokeStyle = r.done ? "#22c55e" : "#38bdf8"; g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, 4, 0, 7); g.stroke();
  }
  const [px, py] = P(st.pos.x, st.pos.z);
  g.save(); g.translate(px, py); g.rotate(st.headingRad);
  g.fillStyle = "#fff";
  g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7);
  g.closePath(); g.fill();
  g.restore();
}

// ---------------- cockpit instrument panel ----------------
export function drawCockpit(canvas, st) {
  const g = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);
  // glareshield + panel body
  g.fillStyle = "#141a22";
  g.beginPath();
  g.moveTo(60, H); g.lineTo(150, 66); g.quadraticCurveTo(W / 2, 6, W - 150, 66);
  g.lineTo(W - 60, H); g.closePath(); g.fill();
  g.strokeStyle = "rgba(255,214,10,.5)"; g.lineWidth = 2.5; g.stroke();
  g.fillStyle = "#ffd60a"; g.font = "900 21px Arial"; g.textAlign = "center";
  g.fillText("MONSUN POST · " + st.planeName, W / 2, 52);
  const gauges = [
    { x: 215, label: "AIRSPEED KT", value: st.speedKt, max: 200, fmt: v => Math.round(v) },
    { x: 415, label: "ATTITUDE", att: true },
    { x: 615, label: "ALTIMETER FT", value: st.altFt, max: 8000, fmt: v => Math.round(v).toLocaleString() },
    { x: 815, label: "HEADING", value: ((st.headingDeg % 360) + 360) % 360, max: 360, fmt: v => String(Math.round(v)).padStart(3, "0") + "°" },
    { x: 1000, label: "FUEL", value: st.fuel / st.fuelMax * 100, max: 100, fmt: v => Math.round(v) + "%" },
  ];
  for (const ga of gauges) {
    const cx = ga.x, cy = 168, r = 78;
    g.beginPath(); g.arc(cx, cy, r, 0, 7);
    g.fillStyle = "#0b1220"; g.fill();
    g.lineWidth = 5; g.strokeStyle = "#3b4a5c"; g.stroke();
    g.lineWidth = 2; g.strokeStyle = "rgba(255,214,10,.65)";
    g.beginPath(); g.arc(cx, cy, r - 6, 0, 7); g.stroke();
    if (ga.att) {
      g.save();
      g.beginPath(); g.arc(cx, cy, r - 10, 0, 7); g.clip();
      g.translate(cx, cy); g.rotate(-st.rollRad);
      const pitchPx = st.pitchRad * 90;
      g.fillStyle = "#2f7fc4"; g.fillRect(-r, -r + pitchPx, r * 2, r);
      g.fillStyle = "#8a5a2b"; g.fillRect(-r, pitchPx, r * 2, r);
      g.fillStyle = "#fff"; g.fillRect(-r, pitchPx - 1.5, r * 2, 3);
      g.restore();
      g.strokeStyle = "#ffd60a"; g.lineWidth = 5;
      g.beginPath();
      g.moveTo(cx - 42, cy); g.lineTo(cx - 14, cy); g.lineTo(cx, cy + 10);
      g.lineTo(cx + 14, cy); g.lineTo(cx + 42, cy); g.stroke();
    } else {
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
        g.strokeStyle = "#bae6fd"; g.lineWidth = i % 5 === 0 ? 3.4 : 1.8;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * (r - 18), cy + Math.sin(a) * (r - 18));
        g.lineTo(cx + Math.cos(a) * (r - 30), cy + Math.sin(a) * (r - 30));
        g.stroke();
      }
      const frac = Math.max(0, Math.min(1, ga.value / ga.max));
      const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
      g.strokeStyle = "#ffd60a"; g.lineWidth = 5; g.lineCap = "round";
      g.beginPath(); g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * (r - 24), cy + Math.sin(a) * (r - 24)); g.stroke();
      g.fillStyle = "#f8fafc";
      g.beginPath(); g.arc(cx, cy, 8, 0, 7); g.fill();
      g.fillStyle = "#fff"; g.font = "900 25px Arial";
      g.fillText(ga.fmt(ga.value), cx, cy + 52);
    }
    g.fillStyle = "#7dd3fc"; g.font = "900 15px Arial";
    g.fillText(ga.label, cx, cy + r + 24);
  }
  // warning lamps row
  const lamps = [
    ["GEAR " + (st.gearDown ? "DOWN" : "UP"), st.gearDown ? "#22c55e" : "#475569"],
    ["FLAPS " + (st.flaps ? "SET" : "UP"), st.flaps ? "#ffd60a" : "#475569"],
    ["STALL", st.stalling ? "#ef4444" : "#334155"],
    ["STORM", st.inStorm ? "#ef4444" : "#334155"],
    ["WINDOW", st.windowLeft !== null && st.windowLeft < 45 ? "#ef4444" : "#22c55e"],
  ];
  lamps.forEach(([label, color], i) => {
    const x = W / 2 - 330 + i * 168, y = H - 20;
    g.fillStyle = color;
    g.beginPath(); g.arc(x - 52, y - 6, 8, 0, 7); g.fill();
    g.fillStyle = "#e2e8f0"; g.font = "900 17px Arial"; g.textAlign = "left";
    g.fillText(label, x - 38, y);
    g.textAlign = "center";
  });
}

export function renderDebrief(grade, title, rows) {
  el.debGrade.textContent = grade;
  el.debGrade.style.color = grade === "S" ? "#ffd60a" : grade === "F" ? "#f87171" : "#7dd3fc";
  el.debTitle.textContent = title;
  el.debRows.innerHTML = rows.map(([k, v]) =>
    `<div class="plan-row"><span>${k}</span><b>${v}</b></div>`).join("");
}
