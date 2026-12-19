// MONSUN POST — game logic: flight model, the Monsoon Window decision,
// stages, landing grades, career/save, screens and screenshot poses.
import * as THREE from "three";
import { AIRFIELDS, AIRCRAFT, SORTIES, REFITS, FEATS, PARTS,
  fieldById } from "./data.js";
import { buildWorld, buildRings, buildDropZone, buildPlane } from "./world.js";
import * as ui from "./ui.js";

const params = new URLSearchParams(location.search);
const SHOT = params.get("shot");

// ---------- save ----------
const SAVE_KEY = "monsun-post-save-v1";
function freshSave() {
  return { credits: 350, creditsEarned: 350, planeId: "kutilang",
    ownedPlanes: ["kutilang"], refits: [], feats: [], completed: [],
    visited: ["banda"], log: [] };
}
let save = freshSave();
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) save = Object.assign(freshSave(), JSON.parse(raw));
} catch (e) { /* private mode: play unsaved */ }
if (SHOT) { // deterministic, generous profile for screenshots
  save = freshSave();
  save.credits = 4850; save.creditsEarned = 9240;
  save.ownedPlanes = AIRCRAFT.map(p => p.id);
  save.planeId = "rajawali";
  save.refits = REFITS.slice(0, 13).map(r => r.id);
  save.feats = FEATS.slice(0, 15).map(f => f.id);
  save.completed = [0, 1, 2, 3, 4, 5, 6];
  save.visited = AIRFIELDS.map(f => f.id);
  save.log = [
    "<b>Day 8</b> — night mail AMBON → MAKASSAR, grade A, +1,025 cr",
    "<b>Day 9</b> — diverted to KUPANG, mail safe, +300 cr",
    "<b>Day 10</b> — airdrop bullseye off BIAK atoll, +900 cr",
    "<b>Day 11</b> — pushed FRONT No.2, landed BANDA NEIRA after close, +1,720 cr",
    "<b>Day 12</b> — TERNATE → SORONG medevac, grade <b>S</b>, +1,170 cr",
  ];
}
function persist() {
  if (SHOT) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
}
function earnFeat(id) {
  if (!save.feats.includes(id)) {
    save.feats.push(id);
    const f = FEATS.find(x => x.id === id);
    if (f) ui.toast("★ FEAT EARNED — " + f.name.toUpperCase());
  }
}

// ---------- world ----------
const world = buildWorld(document.getElementById("gl"));
const { scene, camera, renderer } = world;
let planeSpec = AIRCRAFT.find(p => p.id === save.planeId);
let planeMesh = buildPlane(planeSpec);
scene.add(planeMesh);
function swapPlaneMesh() {
  scene.remove(planeMesh);
  planeSpec = AIRCRAFT.find(p => p.id === save.planeId);
  planeMesh = buildPlane(planeSpec);
  scene.add(planeMesh);
}

// ---------- audio (synthesised, starts on first input) ----------
let audio = null, muted = false;
function ensureAudio() {
  if (audio || SHOT) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(); osc.type = "sawtooth"; osc.frequency.value = 62;
    const filt = ctx.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = 420;
    const gain = ctx.createGain(); gain.gain.value = 0;
    osc.connect(filt).connect(gain).connect(ctx.destination);
    osc.start();
    audio = { ctx, osc, gain };
  } catch (e) {}
}
function chime(freq = 880, dur = 0.22) {
  if (!audio || muted) return;
  const o = audio.ctx.createOscillator(), g = audio.ctx.createGain();
  o.type = "sine"; o.frequency.value = freq;
  g.gain.setValueAtTime(0.16, audio.ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.ctx.currentTime + dur);
  o.connect(g).connect(audio.ctx.destination);
  o.start(); o.stop(audio.ctx.currentTime + dur);
}

// ---------- flight state ----------
const S = {
  mode: "hangar", // hangar | board | flight | debrief
  selSortie: 7, freeFlight: false,
  pos: new THREE.Vector3(), heading: 0, pitch: 0, roll: 0,
  speed: 0, throttle: 0, gearDown: true, flaps: false,
  fuel: 100, fuelMax: 100, damage: {}, stage: 1, ringsHit: 0,
  windowLeft: null, windKt: 0, windFrom: 240, inStorm: false,
  stalling: false, dropped: false, dropScore: null, crateVel: null,
  cockpit: false, paused: false, time: 0, sortieIdx: null,
  route: null, vsFpm: 0, maxAltFt: 0, maxSpeedKt: 0, tookDamage: false,
};
for (const p of PARTS) S.damage[p] = 100;

const keys = {};
let mouseX = 0, mouseY = 0, mouseDown = false;
addEventListener("keydown", e => {
  keys[e.code] = true; ensureAudio();
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code))
    e.preventDefault();
  if (S.mode !== "flight") return;
  if (e.code === "KeyC") { S.cockpit = !S.cockpit; ui.el.cockpit.classList.toggle("hidden", !S.cockpit); }
  if (e.code === "KeyG" && S.pos.y > 30) { S.gearDown = !S.gearDown; ui.toast(S.gearDown ? "GEAR DOWN" : "GEAR UP"); }
  if (e.code === "KeyF") { S.flaps = !S.flaps; ui.toast(S.flaps ? "FLAPS SET" : "FLAPS UP"); }
  if (e.code === "KeyP") { S.paused = !S.paused; ui.el.pauseTag.classList.toggle("hidden", !S.paused); }
  if (e.code === "KeyM") { muted = !muted; ui.toast(muted ? "SOUND OFF" : "SOUND ON"); }
  if (e.code === "Space") dropCrate();
  if (e.code === "Escape") endToBoard();
});
addEventListener("keyup", e => keys[e.code] = false);
addEventListener("mousemove", e => {
  mouseX = (e.clientX / innerWidth - 0.5) * 2;
  mouseY = (e.clientY / innerHeight - 0.5) * 2;
});
addEventListener("mousedown", () => { mouseDown = true; ensureAudio(); });
addEventListener("mouseup", () => mouseDown = false);
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

function refitStat(stat) {
  return REFITS.filter(r => r.stat === stat && save.refits.includes(r.id))
    .reduce((a, r) => a + r.amt, 0);
}
function effectiveSpec() {
  return {
    speed: planeSpec.speed + refitStat("speed"),
    climb: planeSpec.climb + refitStat("climb"),
    fuel: planeSpec.fuel + refitStat("fuel"),
    handling: planeSpec.handling + refitStat("handling"),
  };
}

// ---------- sortie setup ----------
function startSortie(idx, airborne = false) {
  S.freeFlight = idx === null;
  S.sortieIdx = idx;
  const sortie = idx === null ? null : SORTIES[idx];
  const from = sortie ? fieldById(sortie.from) : fieldById("banda");
  const to = sortie ? fieldById(sortie.to) : fieldById("ambon");
  S.route = { from, to, sortie };
  const eff = effectiveSpec();
  S.fuelMax = eff.fuel; S.fuel = eff.fuel;
  for (const p of PARTS) S.damage[p] = 100;
  S.stage = 1; S.ringsHit = 0; S.rotateHinted = false; S.touchdown = null; S.wasAirborne = false; S.dropped = false; S.dropScore = null;
  S.tookDamage = false; S.maxAltFt = 0; S.maxSpeedKt = 0;
  S.windKt = sortie ? sortie.wind : 12;
  S.windowLeft = sortie ? sortie.window : null;
  S.gearDown = true; S.flaps = false; S.paused = false;
  buildRings(scene, from, to, sortie ? sortie.rings : 6, world);
  if (world.dropRing) { scene.remove(world.dropRing); world.dropRing = null; }
  if (world.dropLabel) { scene.remove(world.dropLabel); world.dropLabel = null; }
  if (sortie && sortie.kind === "drop") {
    const mx = from.x + (to.x - from.x) * 0.62, mz = from.z + (to.z - from.z) * 0.62;
    buildDropZone(scene, mx, mz, world,
      save.refits.includes("chute") ? 92 : 70);
    S.dropZone = { x: mx, z: mz };
  } else S.dropZone = null;
  // place on the departure runway, facing down it
  const a = THREE.MathUtils.degToRad(from.hdg);
  S.heading = a; S.pitch = 0; S.roll = 0;
  if (airborne) {
    S.pos.set(from.x + Math.sin(a) * 260, 190, from.z - Math.cos(a) * 260);
    S.speed = eff.speed * 0.72; S.throttle = 0.78; S.gearDown = false;
    S.stage = 2;
  } else {
    S.pos.set(from.x - Math.sin(a) * from.len * 0.38, from.elev + 5.2,
      from.z + Math.cos(a) * from.len * 0.38);
    S.speed = 0; S.throttle = 0;
  }
  S.mode = "flight";
  ui.show("hud");
  ui.el.cockpit.classList.toggle("hidden", !S.cockpit);
  ui.buildSysRows();
  ui.toast(sortie ? `SORTIE ${idx + 1} — ${from.name} → ${to.name}` : "FREE FLIGHT — BANDA SEA");
}

function dropCrate() {
  if (!S.dropZone || S.dropped || S.pos.y < 40) return;
  S.dropped = true;
  const crate = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5),
    new THREE.MeshStandardMaterial({ color: 0xd6b25e, roughness: 1 }));
  crate.position.copy(S.pos).y -= 6;
  const chute = new THREE.Mesh(new THREE.ConeGeometry(7, 4, 10),
    new THREE.MeshStandardMaterial({ color: 0xa78bfa, roughness: 1 }));
  chute.position.y = 6; crate.add(chute);
  scene.add(crate);
  world.crate = crate;
  S.crateVel = new THREE.Vector3(Math.sin(S.heading) * S.speed * 0.16, -6,
    -Math.cos(S.heading) * S.speed * 0.16);
  ui.toast("CARGO AWAY!");
  chime(520, 0.3);
}

// ---------- landing / debrief ----------
function runwayLocal(f) {
  const a = THREE.MathUtils.degToRad(f.hdg);
  const dx = S.pos.x - f.x, dz = S.pos.z - f.z;
  return { along: dx * Math.sin(a) - dz * Math.cos(a),
           across: dx * Math.cos(a) + dz * Math.sin(a) };
}
function nearestField() {
  let best = null, bd = 1e9;
  for (const f of AIRFIELDS) {
    const d = Math.hypot(S.pos.x - f.x, S.pos.z - f.z);
    if (d < bd) { bd = d; best = f; }
  }
  return { field: best, dist: bd };
}

function finishSortie(kind, field, touchdown) {
  const sortie = S.route.sortie;
  S.mode = "debrief";
  if (audio) audio.gain.gain.value = 0;
  if (!sortie) { endToBoard(); return; }
  const rows = [];
  let pay = 0, grade = "F", title = "";
  const ringsTotal = sortie.rings;
  if (kind === "crash") {
    title = "DOWN IN THE BANDA SEA";
    rows.push(["Result", "Aircraft lost — crew fished out by fishers"],
      ["Rings threaded", S.ringsHit + " / " + ringsTotal],
      ["Pay", "0 cr"], ["Season", "The mail waits for no storm. Try again."]);
    save.log.push(`<b>Sortie ${S.sortieIdx + 1}</b> — lost near ${field ? field.name : "open sea"}, crew safe`);
  } else {
    const isDest = field.id === sortie.to;
    const pushed = isDest && S.windowLeft !== null && S.windowLeft < 0;
    const diverted = !isDest;
    const sink = Math.abs(touchdown.sinkFpm);
    const centre = Math.abs(touchdown.across);
    let score = 100 - Math.min(46, sink / 14) - Math.min(26, centre * 1.5)
      - (ringsTotal - S.ringsHit) * 6 - (S.tookDamage ? 10 : 0);
    if (S.dropZone) score += S.dropScore === null ? -18 : Math.max(0, 14 - S.dropScore / 6);
    grade = score >= 92 ? "S" : score >= 80 ? "A" : score >= 64 ? "B" : score >= 46 ? "C" : "D";
    pay = sortie.pay;
    if (pushed) pay *= 2;
    if (diverted) pay = Math.round(pay / 2);
    pay += S.ringsHit * 25;
    if (grade === "S") pay += 200; else if (grade === "A") pay += 100;
    if (sortie.kind === "medevac" && save.refits.includes("seats")) pay += 150;
    title = pushed ? "PUSHED THE WINDOW — DOUBLE PAY"
      : diverted ? "DIVERTED — MAIL SAFE AT " + field.name
      : grade === "S" ? "PERFECT DELIVERY" : "DELIVERED TO " + field.name;
    rows.push(
      ["Route", `${S.route.from.name} → ${field.name}${diverted ? " (divert)" : ""}`],
      ["Touchdown sink", Math.round(sink) + " ft/min"],
      ["Centreline offset", centre.toFixed(1) + " m"],
      ["Crosswind", S.windKt + " kt"],
      ["Rings threaded", S.ringsHit + " / " + ringsTotal],
      ...(S.dropZone ? [["Airdrop", S.dropScore === null ? "never dropped"
        : Math.round(S.dropScore) + " m from centre"]] : []),
      ["Fuel remaining", Math.round(S.fuel / S.fuelMax * 100) + "%"],
      ["Monsoon window", pushed ? "CLOSED — you pushed through ×2"
        : Math.max(0, Math.floor(S.windowLeft)) + "s to spare"],
      ["Pay", "+" + pay.toLocaleString() + " cr"]);
    save.credits += pay; save.creditsEarned += pay;
    if (!save.completed.includes(S.sortieIdx)) save.completed.push(S.sortieIdx);
    if (!save.visited.includes(field.id)) save.visited.push(field.id);
    save.log.push(`<b>Sortie ${S.sortieIdx + 1}</b> — ${S.route.from.name} → ${field.name}, grade <b>${grade}</b>, +${pay.toLocaleString()} cr`);
    // feats
    earnFeat("first");
    if (S.ringsHit >= 5) earnFeat("rings5");
    if (S.ringsHit === ringsTotal && ringsTotal > 0) earnFeat("allrings");
    if (pushed) earnFeat("push");
    if (diverted) earnFeat("divert");
    if (grade === "S") earnFeat("butter");
    if (S.windKt >= 20) earnFeat("xwind");
    if (S.dropScore !== null && S.dropScore < 92) earnFeat("drop1");
    if (S.dropScore !== null && S.dropScore < 25) earnFeat("dropbull");
    if (sortie.kind === "medevac") earnFeat("medevac");
    if (sortie.kind === "night") earnFeat("night");
    if (sortie.kind === "storm") earnFeat("storm");
    if (S.fuel / S.fuelMax < 0.08) earnFeat("fuel");
    if (save.credits >= 3000) earnFeat("rich");
    if (save.visited.length >= 7) earnFeat("seven");
    if (save.completed.length >= 7) earnFeat("half");
    if (save.completed.length >= 14) { earnFeat("season"); earnFeat("legend"); }
    if (!S.tookDamage) earnFeat("gentle");
    for (const p of AIRCRAFT)
      if (save.creditsEarned >= p.unlock && !save.ownedPlanes.includes(p.id)) {
        save.ownedPlanes.push(p.id);
        ui.toast("✈ NEW AIRCRAFT UNLOCKED — " + p.name);
      }
    if (save.ownedPlanes.length >= 4) earnFeat("fleet");
  }
  if (S.maxSpeedKt > 170) earnFeat("speed");
  if (S.maxAltFt > 6000) earnFeat("high");
  persist();
  ui.renderDebrief(grade, title, rows);
  ui.show("debrief");
  chime(grade === "F" ? 196 : 1046, 0.5);
}

function endToBoard() {
  S.mode = "board";
  if (audio) audio.gain.gain.value = 0;
  ui.renderBoard(save, S.selSortie, pickSortie);
  ui.show("board");
}
function pickSortie(i) {
  S.selSortie = i;
  ui.renderBoard(save, i, pickSortie);
  const s = SORTIES[i];
  buildRings(scene, fieldById(s.from), fieldById(s.to), s.rings, world);
}

// ---------- screens wiring ----------
function goHangar() {
  S.mode = "hangar";
  ui.renderHangar(save,
    id => { save.planeId = id; swapPlaneMesh(); persist(); goHangar(); },
    id => {
      const r = REFITS.find(x => x.id === id);
      if (save.credits >= r.cost && !save.refits.includes(id)) {
        save.credits -= r.cost; save.refits.push(id);
        if (save.refits.length >= 5) earnFeat("refit5");
        if (save.refits.length >= 20) earnFeat("refit20");
        persist(); goHangar();
      }
    });
  ui.show("hangar");
}
document.getElementById("toBoardBtn").onclick = () => { ensureAudio(); endToBoard(); };
document.getElementById("toHangarBtn").onclick = goHangar;
document.getElementById("launchBtn").onclick = () => { ensureAudio(); startSortie(S.selSortie); };
document.getElementById("freeFlyBtn").onclick = () => { ensureAudio(); startSortie(null, true); };
document.getElementById("debBtn").onclick = endToBoard;

// ---------- flight model ----------
function stepFlight(dt) {
  const eff = effectiveSpec();
  const airborne = S.pos.y > (nearestField().field.elev + 6.5) || S.speed > 46;
  // throttle
  if (keys.KeyW || keys.ShiftLeft) S.throttle = Math.min(1, S.throttle + dt * 0.55);
  if (keys.KeyS || keys.ControlLeft) S.throttle = Math.max(0, S.throttle - dt * 0.55);
  if (keys.KeyB) S.throttle = Math.max(0, S.throttle - dt * 1.4);
  // controls: arrows / mouse steer, A/D rudder
  const pitchIn = (keys.ArrowUp ? -1 : 0) + (keys.ArrowDown ? 1 : 0)
    + (mouseDown ? mouseY * 1.15 : 0);
  const rollIn = (keys.ArrowLeft ? -1 : 0) + (keys.ArrowRight ? 1 : 0)
    + (mouseDown ? mouseX * 1.15 : 0);
  const rudder = (keys.KeyA ? -1 : 0) + (keys.KeyD ? 1 : 0);
  const authority = Math.min(1, S.speed / 70) * (0.55 + eff.handling / 130);
  if (airborne) {
    S.pitch = THREE.MathUtils.clamp(S.pitch + pitchIn * dt * 0.62 * authority, -0.46, 0.5);
    S.roll = THREE.MathUtils.clamp(S.roll + rollIn * dt * 2.1 * authority, -1.15, 1.15);
    if (!rollIn) S.roll *= Math.pow(0.32, dt);
    if (!pitchIn) S.pitch *= Math.pow(0.74, dt);
    S.heading += (Math.sin(S.roll) * 0.62 + rudder * 0.16) * dt * authority;
  } else {
    S.roll *= Math.pow(0.001, dt);
    S.pitch = keys.ArrowDown && S.speed > 52 ? Math.min(0.24, S.pitch + dt * 0.5) : 0;
    S.heading += rudder * dt * 0.35 * Math.min(1, S.speed / 40);
  }
  // speed: engine vs drag vs gravity along pitch
  const maxSpeed = eff.speed * (S.gearDown ? 0.86 : 1);
  const stallSpeed = (S.flaps ? 44 : 56) - (save.refits.includes("flaps2") ? 7 : 0);
  const accel = S.throttle * 42 - S.speed * S.speed / (maxSpeed * 2.7)
    - Math.sin(S.pitch) * 30 - (keys.KeyB && !airborne ? 34 : 0);
  S.speed = Math.max(0, S.speed + accel * dt);
  S.stalling = airborne && S.speed < stallSpeed && S.pos.y > 26;
  // wind + storm turbulence
  S.inStorm = world.fronts.some(fr => {
    const dx = S.pos.x - fr.grp.position.x, dz = S.pos.z - fr.grp.position.z;
    const along = dx * Math.cos(fr.rot) - dz * Math.sin(fr.rot);
    return Math.abs(along) < 130 && Math.abs(dx) < 900 && Math.abs(dz) < 900;
  });
  const gust = S.inStorm ? Math.sin(S.time * 7.3) * 0.16 + Math.sin(S.time * 13.7) * 0.09
    : Math.sin(S.time * 1.7) * 0.012 * S.windKt / 14;
  const climbRate = Math.sin(S.pitch) * S.speed * 0.92
    - (S.pos.y > 13 ? (1 - S.throttle) * 5.5 : 0)
    + (S.stalling ? -26 : 0) + gust * 60;
  const prevY = S.pos.y;
  S.pos.x += Math.sin(S.heading) * S.speed * dt * 0.62
    + Math.sin(THREE.MathUtils.degToRad(S.windFrom)) * S.windKt * dt * 0.14;
  S.pos.z += -Math.cos(S.heading) * S.speed * dt * 0.62
    - Math.cos(THREE.MathUtils.degToRad(S.windFrom)) * S.windKt * dt * 0.14;
  S.pos.y += climbRate * dt * 0.62;
  S.vsFpm = dt > 0 ? (S.pos.y - prevY) / dt * 163 : 0;
  // fuel
  const econ = save.refits.includes("winglets") ? 0.8 : 1;
  S.fuel = Math.max(0, S.fuel - S.throttle * dt * 0.34 * econ);
  if (S.fuel <= 0) S.throttle = 0;
  // storm damage over time
  if (S.inStorm && airborne) {
    const rate = save.refits.includes("deice") ? 0.5 : 1.15;
    damagePart("WING", rate * dt); damagePart("FLAP", rate * 0.8 * dt);
    if (Math.random() < dt * 0.25) { damagePart("ENGINE", 2.2); ui.toast("⚡ LIGHTNING STRIKE NEARBY"); chime(140, 0.4); }
  }
  S.maxAltFt = Math.max(S.maxAltFt, S.pos.y * 3.28);
  S.maxSpeedKt = Math.max(S.maxSpeedKt, S.speed);
  // window timer
  if (S.windowLeft !== null && airborne) S.windowLeft -= dt;
  // rings
  for (const r of world.rings) {
    if (!r.done && S.pos.distanceTo(r.pos) < 46) {
      r.done = true; S.ringsHit++;
      r.mesh.material.color.set(0x22c55e);
      r.label.visible = false;
      ui.toast(`◯ RING ${S.ringsHit}/${world.rings.length} — +25 cr`);
      chime(880 + S.ringsHit * 60);
      if (S.stage === 1) S.stage = 2;
      if (S.ringsHit === world.rings.length) S.stage = 3;
    }
  }
  if (S.stage === 1 && S.pos.y > 150) S.stage = 2;
  if (S.stage === 1 && !airborne && S.speed > 58 && !S.rotateHinted) {
    S.rotateHinted = true;
    ui.toast("ROTATE — pull ↓ or hold mouse down");
  }
  // crate fall
  if (world.crate && S.crateVel) {
    S.crateVel.y = Math.max(-16, S.crateVel.y - 22 * dt);
    const drag = Math.pow(0.5, dt);
    S.crateVel.x *= drag; S.crateVel.z *= drag;
    world.crate.position.addScaledVector(S.crateVel, dt);
    if (world.crate.position.y <= 3) {
      S.dropScore = Math.hypot(world.crate.position.x - S.dropZone.x,
        world.crate.position.z - S.dropZone.z);
      ui.toast(S.dropScore < 92
        ? `🎯 AIRDROP ${Math.round(S.dropScore)} m FROM CENTRE`
        : `AIRDROP MISSED BY ${Math.round(S.dropScore)} m`);
      chime(S.dropScore < 92 ? 1174 : 330, 0.4);
      S.crateVel = null;
      if (S.stage < 3) S.stage = 3;
    }
  }
  // ground contact
  const { field, dist } = nearestField();
  const groundY = dist < field.len * 1.05 ? field.elev + 5.2 : 5.2;
  if (S.pos.y > groundY + 9) S.wasAirborne = true;
  if (S.pos.y <= groundY + 0.4) {
    const sinkFpm = S.vsFpm;
    S.pos.y = groundY;
    const loc = runwayLocal(field);
    const onRunway = dist < field.len * 0.62 && Math.abs(loc.across) < 26
      && Math.abs(loc.along) < field.len * 0.56;
    const wasAirborne = S.wasAirborne; S.wasAirborne = false;
    if (wasAirborne && airborne) {
      if (!S.gearDown && planeSpec.id !== "camar") {
        damagePart("GEAR", 55); damagePart("HULL", 34); damagePart("PROP", 40);
        ui.toast("💥 BELLY LANDING — NO GEAR!");
      }
      if (sinkFpm < -950 || (!onRunway && dist >= field.len * 1.05 && planeSpec.id !== "camar")) {
        if (S.route.sortie) { finishSortie("crash", field); return; }
        ui.toast("💥 HARD IMPACT — free flight resets");
        startSortie(null, true); return;
      }
      if (sinkFpm < -560) {
        damagePart("GEAR", 26); damagePart("HULL", 14);
        ui.toast("⚠ HARD LANDING — gear bent");
      }
      if (S.route.sortie && (S.stage >= 2 || S.ringsHit > 0)) {
        S.touchdown = { field, sinkFpm, across: loc.across };
      }
      if (S.route.sortie && S.stage < 2)
        ui.toast("TOUCHDOWN — take off again, the mail is still aboard");
    }
    if (S.speed < 4) S.pitch = 0;
    if (!S.touchdown && S.speed < 7 && S.stage >= 2 && S.route.sortie
        && dist < field.len * 1.3) {
      S.touchdown = { field, sinkFpm: -320, across: loc.across };
    }
    if (S.touchdown && S.speed < 34 && S.route.sortie) {
      const td = S.touchdown; S.touchdown = null;
      td.field = nearestField().field;
      finishSortie("landed", td.field, td);
      return;
    }
  }
  // engine audio
  if (audio && !muted) {
    audio.osc.frequency.value = 52 + S.throttle * 88 + S.speed * 0.12;
    audio.gain.gain.value = 0.018 + S.throttle * 0.05;
  } else if (audio) audio.gain.gain.value = 0;
}

function damagePart(part, amt) {
  const before = S.damage[part];
  S.damage[part] = Math.max(0, before - amt);
  if (amt > 1.5) S.tookDamage = true;
}

// ---------- camera + ambient animation ----------
function updateAmbient(dt) {
  world.seaTex.offset.y += dt * 0.006;
  world.seaTex.offset.x += dt * 0.002;
  for (const b of world.beacons)
    b.material.color.setHex(Math.sin(S.time * 3.4) > 0 ? 0x22ff88 : 0xff4444);
  for (const boat of world.boats) {
    boat.position.y = Math.sin(S.time * 0.9 + boat.position.x) * 0.8;
    boat.rotation.z = Math.sin(S.time * 0.7 + boat.position.z) * 0.05;
  }
  for (const cloud of world.clouds) {
    cloud.position.x += dt * 7;
    if (cloud.position.x > 2100) cloud.position.x = -2100;
  }
  world.fronts.forEach((fr, i) => {
    fr.grp.position.x = fr.baseX + Math.sin(S.time * 0.016 + i * 2.1) * 130;
    fr.grp.position.z = fr.baseZ + Math.cos(S.time * 0.013 + i * 1.7) * 90;
    fr.flash = Math.max(0, fr.flash - dt * 3);
    if (Math.random() < dt * 0.35) fr.flash = 1;
    fr.wall.material.color.setScalar(0.82 + fr.flash * 0.75);
  });
  for (const r of world.rings) {
    r.mesh.rotation.z += dt * 0.5;
    const s = 1 + Math.sin(S.time * 2.6 + r.index) * 0.045;
    r.mesh.scale.setScalar(s);
  }
  if (world.destBeam) world.destBeam.material.opacity = 0.26 + Math.sin(S.time * 3) * 0.12;
  if (world.dropRing) world.dropRing.scale.setScalar(1 + Math.sin(S.time * 3.2) * 0.05);
  planeMesh.userData.prop.rotation.z += dt * (4 + S.throttle * 46 + S.speed * 0.22);
  world.sun.target.position.copy(S.pos);
  world.sun.position.set(S.pos.x - 900, 800, S.pos.z + 500);
}

function updateCamera(dt) {
  planeMesh.position.copy(S.pos);
  planeMesh.rotation.set(0, 0, 0);
  planeMesh.rotateY(-S.heading);
  planeMesh.rotateX(-S.pitch);
  planeMesh.rotateZ(S.roll);
  if (S.mode === "flight" || S.mode === "debrief") {
    if (S.cockpit && S.mode === "flight") {
      const eye = new THREE.Vector3(0, 4.6, -3).applyEuler(planeMesh.rotation)
        .add(S.pos);
      camera.position.copy(eye);
      const look = new THREE.Vector3(0, 3.4, -120).applyEuler(planeMesh.rotation)
        .add(S.pos);
      camera.lookAt(look);
      planeMesh.visible = false;
    } else {
      planeMesh.visible = true;
      const back = new THREE.Vector3(21, 13, 62)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), -S.heading);
      const target = S.pos.clone().add(back);
      camera.position.lerp(target, SHOT ? 1 : Math.min(1, dt * 4.2));
      camera.lookAt(S.pos.x + Math.sin(S.heading) * 60, S.pos.y + 4,
        S.pos.z - Math.cos(S.heading) * 60);
    }
  } else {
    planeMesh.visible = true;
    const f = fieldById("banda");
    const a = S.time * 0.055;
    camera.position.set(f.x + Math.cos(a) * 560, 215, f.z + Math.sin(a) * 560);
    camera.lookAt(f.x, 42, f.z);
    S.pos.set(f.x - Math.sin(THREE.MathUtils.degToRad(f.hdg)) * 40, f.elev + 5.2,
      f.z + Math.cos(THREE.MathUtils.degToRad(f.hdg)) * 40);
    S.heading = THREE.MathUtils.degToRad(f.hdg);
    S.throttle = 0.22;
  }
}

function hudState() {
  const sortie = S.route ? S.route.sortie : null;
  const stageText = !sortie ? "FREE FLIGHT — EXPLORE 7 AIRFIELDS"
    : S.stage === 1 ? "STAGE 1/3 · TAKE OFF + CLIMB"
    : S.stage === 2 ? (sortie.kind === "drop" && !S.dropped
        ? "STAGE 2/3 · AIRDROP IN THE BUOY RING (SPACE)"
        : `STAGE 2/3 · THREAD THE RINGS <b>${S.ringsHit}/${sortie.rings}</b>`)
    : `STAGE 3/3 · LAND AT <b>${S.route.to.name}</b> — OR DIVERT`;
  let targetHdg = null;
  const nextRing = world.rings.find(r => !r.done);
  const tgt = S.stage === 3 || !nextRing
    ? { x: S.route.to.x, z: S.route.to.z }
    : { x: nextRing.pos.x, z: nextRing.pos.z };
  targetHdg = (THREE.MathUtils.radToDeg(
    Math.atan2(tgt.x - S.pos.x, -(tgt.z - S.pos.z))) + 360) % 360;
  return {
    speedKt: S.speed, throttle: S.throttle, altFt: (S.pos.y - 11) * 3.28,
    vsFpm: S.vsFpm, headingDeg: THREE.MathUtils.radToDeg(S.heading),
    targetHdg, damage: S.damage, fuel: S.fuel, fuelMax: S.fuelMax,
    routeLabel: sortie
      ? `${S.route.from.name} → ${S.route.to.name}`
      : "BANDA SEA FREE FLIGHT",
    stageLabel: stageText,
    windLabel: `WIND ${S.windFrom}° / ${S.windKt} KT${S.windKt >= 18 ? " · XWIND LANDING" : ""}${S.inStorm ? " · IN STORM FRONT" : ""}`,
    windowLeft: S.windowLeft,
    pos: S.pos, headingRad: S.heading, route: S.route, rings: world.rings,
    planeName: planeSpec.name, gearDown: S.gearDown, flaps: S.flaps,
    stalling: S.stalling, inStorm: S.inStorm,
    rollRad: S.roll, pitchRad: S.pitch,
  };
}

// ---------- screenshot poses ----------
function setupShot() {
  if (SHOT === "hangar") { goHangar(); return; }
  if (SHOT === "board") {
    S.selSortie = 7;
    pickSortie(7);
    endToBoard();
    return;
  }
  // cover + cockpit: mid-sortie, rings ahead, storm front abeam
  S.selSortie = 7;
  startSortie(7, true);
  const from = fieldById("banda"), to = fieldById("ternate");
  S.pos.set(from.x + (to.x - from.x) * 0.30, 258, from.z + (to.z - from.z) * 0.30);
  S.heading = Math.atan2(to.x - from.x, -(to.z - from.z));
  S.pitch = 0.06; S.roll = -0.14; S.speed = 138; S.throttle = 0.82;
  S.gearDown = false; S.flaps = false;
  S.ringsHit = 2; S.stage = 2; S.windowLeft = 168; S.windKt = 22;
  S.fuel = S.fuelMax * 0.68; S.vsFpm = 640;
  world.rings.forEach((r, i) => {
    if (i < 2) { r.done = true; r.mesh.material.color.set(0x22c55e); r.label.visible = false; }
  });
  S.damage.WING = 88; S.damage.FLAP = 76; S.damage.HULL = 94;
  if (SHOT === "cockpit") {
    S.cockpit = true;
    ui.el.cockpit.classList.remove("hidden");
  }
  ui.toast("◯ RING 2/7 — FRONT No.2 CLOSING TERNATE");
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (SHOT) dt = 0.016;
  S.time += dt;
  if (S.mode === "flight" && !S.paused && !SHOT) stepFlight(dt);
  updateAmbient(dt);
  updateCamera(dt);
  if (S.mode === "flight" || S.mode === "debrief") {
    const st = hudState();
    ui.updateHud(st);
    ui.drawMinimap(document.getElementById("minimap"), st, world.fronts);
    for (const id of ["sysBox", "minimapBox", "controlsHint"])
      document.getElementById(id).style.display = S.cockpit ? "none" : "";
    if (S.cockpit) ui.drawCockpit(ui.el.cockpit, st);
  }
  if (S.mode === "board")
    ui.drawBoardMap(document.getElementById("mapCanvas"), S.selSortie, world.fronts, S.time);
  renderer.render(scene, camera);
}

window.__monsun = { S, save, startSortie, stepFlight, keys, world };
if (SHOT) setupShot(); else goHangar();
requestAnimationFrame(frame);
