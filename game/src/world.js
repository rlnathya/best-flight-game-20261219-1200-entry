// MONSUN POST — the 3D Banda Sea: islands, volcano, runways, rings,
// storm fronts, clouds and the player's aircraft, all procedural.
import * as THREE from "three";
import { AIRFIELDS } from "./data.js";

// tiny deterministic rng so every load (and screenshot) matches
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function buildWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = "webgl";
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfe4ee, 1100, 4200);
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.5, 6000);

  // dusk sky dome with a painted gradient
  const skyCanvas = document.createElement("canvas");
  skyCanvas.width = 4; skyCanvas.height = 256;
  const g = skyCanvas.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#1d4e7a"); grad.addColorStop(0.42, "#4a90c4");
  grad.addColorStop(0.68, "#f2b879"); grad.addColorStop(0.82, "#ff8c5a");
  grad.addColorStop(1, "#ffd9a0");
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(4200, 24, 16),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(skyCanvas),
      side: THREE.BackSide, fog: false }));
  scene.add(sky);

  const sun = new THREE.DirectionalLight(0xffd9a8, 2.6);
  sun.position.set(-1400, 900, 700);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -500; sun.shadow.camera.right = 500;
  sun.shadow.camera.top = 500; sun.shadow.camera.bottom = -500;
  sun.shadow.camera.far = 4000;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x1d4e5e, 0.95));

  // sea with a canvas wave texture
  const seaCanvas = document.createElement("canvas");
  seaCanvas.width = seaCanvas.height = 256;
  const sg = seaCanvas.getContext("2d");
  sg.fillStyle = "#14607e"; sg.fillRect(0, 0, 256, 256);
  const rng = makeRng(20261219);
  for (let i = 0; i < 900; i++) {
    sg.strokeStyle = `rgba(${140 + rng() * 90},${210 + rng() * 40},235,${0.10 + rng() * 0.22})`;
    sg.lineWidth = 1 + rng() * 2;
    const x = rng() * 256, y = rng() * 256, w = 8 + rng() * 26;
    sg.beginPath(); sg.moveTo(x, y); sg.lineTo(x + w, y + (rng() - 0.5) * 4); sg.stroke();
  }
  const seaTex = new THREE.CanvasTexture(seaCanvas);
  seaTex.wrapS = seaTex.wrapT = THREE.RepeatWrapping; seaTex.repeat.set(60, 60);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000),
    new THREE.MeshStandardMaterial({ map: seaTex, roughness: 0.55, metalness: 0.1 }));
  sea.rotation.x = -Math.PI / 2; sea.receiveShadow = true;
  scene.add(sea);

  const world = { renderer, scene, camera, sun, seaTex, rings: [], fronts: [],
    beacons: [], boats: [], smoke: [], dropRing: null, crate: null };

  for (const f of AIRFIELDS) buildIsland(scene, f, rng, world);
  scatterIslets(scene, rng);
  buildClouds(scene, rng, world);
  buildFronts(scene, world);
  return world;
}

function buildIsland(scene, f, rng, world) {
  const grp = new THREE.Group();
  grp.position.set(f.x, 0, f.z);
  const R = f.len * 0.95;
  // sand rim + green cone body
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.06, R * 1.22, 7, 36),
    new THREE.MeshStandardMaterial({ color: 0xe8d29a, flatShading: true, roughness: 1 }));
  sand.position.y = 1.5; sand.receiveShadow = true; grp.add(sand);
  const body = new THREE.Mesh(new THREE.ConeGeometry(R, f.peak + 26, 36, 3),
    new THREE.MeshStandardMaterial({ color: f.hue, flatShading: true, roughness: 1 }));
  body.position.y = (f.peak + 26) / 2 - 4;
  body.castShadow = body.receiveShadow = true; grp.add(body);
  if (f.id === "ternate") { // the volcano: dark cone + glowing crater
    const cone = new THREE.Mesh(new THREE.ConeGeometry(R * 0.52, f.peak + 90, 28),
      new THREE.MeshStandardMaterial({ color: 0x4a4238, flatShading: true, roughness: 1 }));
    cone.position.set(-R * 0.34, (f.peak + 90) / 2, -R * 0.2);
    cone.castShadow = true; grp.add(cone);
    const lava = new THREE.Mesh(new THREE.CircleGeometry(R * 0.13, 20),
      new THREE.MeshBasicMaterial({ color: 0xff6b1a }));
    lava.rotation.x = -Math.PI / 2;
    lava.position.set(-R * 0.34, f.peak + 88, -R * 0.2); grp.add(lava);
    for (let i = 0; i < 9; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(9 + i * 3.4, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xf3f4f6, transparent: true,
          opacity: 0.55 - i * 0.045, roughness: 1 }));
      puff.position.set(-R * 0.34 + i * 13, f.peak + 96 + i * 15, -R * 0.2 - i * 4);
      grp.add(puff); world.smoke.push(puff);
    }
  }
  // runway on a flattened apron, aligned to field heading
  const apron = new THREE.Mesh(new THREE.CylinderGeometry(f.len * 0.62, f.len * 0.7, 10, 30),
    new THREE.MeshStandardMaterial({ color: 0x5d8a4e, flatShading: true, roughness: 1 }));
  apron.position.y = 6; apron.receiveShadow = true; grp.add(apron);
  const rwyTex = runwayTexture(f.name);
  const rwy = new THREE.Mesh(new THREE.PlaneGeometry(30, f.len),
    new THREE.MeshStandardMaterial({ map: rwyTex, roughness: 0.9 }));
  rwy.rotation.x = -Math.PI / 2;
  rwy.rotation.z = -THREE.MathUtils.degToRad(f.hdg);
  rwy.position.y = 11.4; rwy.receiveShadow = true; grp.add(rwy);
  f.elev = 11.4;
  // threshold lights + beacon tower
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffd60a });
  for (let i = -5; i <= 5; i += 2) {
    for (const side of [-17, 17]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 6), lightMat);
      const along = (i / 5) * f.len * 0.48;
      const a = THREE.MathUtils.degToRad(f.hdg);
      lamp.position.set(Math.sin(a) * along + Math.cos(a) * side, 12.6,
        -Math.cos(a) * along + Math.sin(a) * side);
      grp.add(lamp);
    }
  }
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3, 26, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 }));
  tower.position.set(R * 0.42, 24, R * 0.3); tower.castShadow = true; grp.add(tower);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x22ff88 }));
  beacon.position.set(R * 0.42, 39, R * 0.3); grp.add(beacon);
  world.beacons.push(beacon);
  // village: colourful houses + palms
  const houseCols = [0xf8fafc, 0xfde68a, 0xfca5a5, 0x93c5fd, 0xa7f3d0, 0xfbcfe8];
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2, r = R * (0.42 + rng() * 0.42);
    const hx = Math.cos(a) * r, hz = Math.sin(a) * r;
    if (Math.abs(hx) < 46 && Math.abs(hz) < f.len * 0.55) continue;
    const hy = Math.max(9, (f.peak + 22) * (1 - r / R) * 0.55);
    const house = new THREE.Mesh(new THREE.BoxGeometry(9, 7, 9),
      new THREE.MeshStandardMaterial({ color: houseCols[i % houseCols.length], roughness: 0.9 }));
    house.position.set(hx, hy, hz); house.rotation.y = rng() * 3;
    house.castShadow = true; grp.add(house);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8, 5, 4),
      new THREE.MeshStandardMaterial({ color: 0xb45309, flatShading: true, roughness: 1 }));
    roof.position.set(hx, hy + 6, hz); roof.rotation.y = house.rotation.y + Math.PI / 4;
    grp.add(roof);
  }
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5a36, roughness: 1 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, flatShading: true, roughness: 1 });
  for (let i = 0; i < 22; i++) {
    const a = rng() * Math.PI * 2, r = R * (0.5 + rng() * 0.5);
    const px = Math.cos(a) * r, pz = Math.sin(a) * r;
    if (Math.abs(px) < 40 && Math.abs(pz) < f.len * 0.55) continue;
    const py = Math.max(8, (f.peak + 20) * (1 - r / R) * 0.5);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1, 13, 5), trunkMat);
    trunk.position.set(px, py + 6, pz); trunk.rotation.z = (rng() - 0.5) * 0.35;
    grp.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(7.5, 4.5, 7), frondMat);
    crown.position.set(px, py + 14, pz); crown.castShadow = true; grp.add(crown);
  }
  // fishing boats at anchor
  for (let i = 0; i < 4; i++) {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4, 2.4, 15),
      new THREE.MeshStandardMaterial({ color: [0xdc2626, 0x0284c7, 0xf59e0b, 0x059669][i], roughness: 0.8 }));
    hull.position.y = 1.2; boat.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 13, 5), trunkMat);
    mast.position.y = 8; boat.add(mast);
    const a = rng() * Math.PI * 2;
    boat.position.set(f.x + Math.cos(a) * R * 1.45, 0, f.z + Math.sin(a) * R * 1.45);
    boat.rotation.y = rng() * 6;
    scene.add(boat); world.boats.push(boat);
  }
  scene.add(grp);
}

function runwayTexture(name) {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 1024;
  const g = c.getContext("2d");
  g.fillStyle = "#2b3440"; g.fillRect(0, 0, 128, 1024);
  g.fillStyle = "#f8fafc";
  g.fillRect(4, 0, 5, 1024); g.fillRect(119, 0, 5, 1024);
  for (let y = 30; y < 1024; y += 92) g.fillRect(59, y, 10, 52);
  for (const y0 of [8, 976]) for (let i = 0; i < 6; i++) g.fillRect(14 + i * 18, y0, 10, 40);
  g.save();
  g.translate(64, 512); g.rotate(-Math.PI / 2);
  g.font = "900 44px Arial"; g.textAlign = "center";
  g.fillStyle = "rgba(255,214,10,.92)";
  g.fillText(name, 0, 15);
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function scatterIslets(scene, rng) {
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xe8d29a, flatShading: true, roughness: 1 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x2f8f5b, flatShading: true, roughness: 1 });
  for (let i = 0; i < 28; i++) {
    const x = (rng() - 0.5) * 3400, z = (rng() - 0.5) * 2800;
    if (AIRFIELDS.some(f => Math.hypot(f.x - x, f.z - z) < 420)) continue;
    const r = 40 + rng() * 110;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.25, 6, 18), sandMat);
    base.position.set(x, 1, z); scene.add(base);
    const top = new THREE.Mesh(new THREE.ConeGeometry(r * 0.88, 16 + rng() * 42, 18), greenMat);
    top.position.set(x, 14 + rng() * 16, z); top.castShadow = true; scene.add(top);
  }
}

function buildClouds(scene, rng, world) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
  const warm = new THREE.MeshBasicMaterial({ color: 0xffe3c2, transparent: true, opacity: 0.94 });
  world.clouds = [];
  for (let i = 0; i < 36; i++) {
    const cloud = new THREE.Group();
    const n = 3 + Math.floor(rng() * 4);
    for (let j = 0; j < n; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(16 + rng() * 26, 9, 7),
        rng() > 0.5 ? mat : warm);
      puff.position.set(j * 26 - n * 12, rng() * 9, (rng() - 0.5) * 26);
      puff.scale.y = 0.55;
      cloud.add(puff);
    }
    cloud.position.set((rng() - 0.5) * 3600, 300 + rng() * 260, (rng() - 0.5) * 3000);
    scene.add(cloud); world.clouds.push(cloud);
  }
}

// three named storm fronts: translucent walls with rain + lightning glow
function buildFronts(scene, world) {
  const defs = [
    { name: "FRONT No.1", x: 300, z: -30, rot: 0.5 },
    { name: "FRONT No.2", x: -40, z: -500, rot: -0.35 },
    { name: "FRONT No.3", x: 420, z: 420, rot: 0.9 },
  ];
  for (const d of defs) {
    const grp = new THREE.Group();
    const wallCanvas = document.createElement("canvas");
    wallCanvas.width = 256; wallCanvas.height = 128;
    const g = wallCanvas.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, "rgba(38,48,72,.96)");
    grad.addColorStop(0.55, "rgba(51,65,85,.88)");
    grad.addColorStop(1, "rgba(71,85,105,.45)");
    g.fillStyle = grad; g.fillRect(0, 0, 256, 128);
    const rng = makeRng(d.x + 777);
    for (let i = 0; i < 260; i++) { // rain streaks
      g.strokeStyle = `rgba(186,230,253,${0.25 + rng() * 0.5})`;
      g.lineWidth = 1.4;
      const x = rng() * 256, y = rng() * 128;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 5, y + 22 + rng() * 26); g.stroke();
    }
    for (let i = 0; i < 46; i++) { // boiling cloud tops
      g.fillStyle = `rgba(${24 + rng() * 30},${32 + rng() * 30},${52 + rng() * 30},.85)`;
      g.beginPath();
      g.arc(rng() * 256, rng() * 34, 16 + rng() * 30, 0, 7);
      g.fill();
    }
    const tex = new THREE.CanvasTexture(wallCanvas);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(1250, 350),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide,
        depthWrite: false }));
    wall.position.y = 168;
    grp.add(wall);
    const label = textSprite(d.name + " · JENDELA MONSUN", "#fca5a5", 64);
    label.position.set(0, 372, 0); label.scale.set(430, 54, 1);
    grp.add(label);
    grp.position.set(d.x, 0, d.z);
    grp.rotation.y = d.rot;
    scene.add(grp);
    world.fronts.push({ grp, wall, name: d.name, baseX: d.x, baseZ: d.z, rot: d.rot,
      flash: 0 });
  }
}

export function textSprite(text, color = "#ffffff", px = 56) {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 128;
  const g = c.getContext("2d");
  g.font = `900 ${px}px Arial`;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = "rgba(0,0,0,.85)"; g.shadowBlur = 12;
  g.fillStyle = color;
  g.fillText(text, 512, 64);
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  spr.scale.set(300, 38, 1);
  return spr;
}

// glowing route rings between two points, arcing over the sea
export function buildRings(scene, from, to, count, world) {
  for (const r of world.rings) scene.remove(r.mesh);
  world.rings = [];
  const a = new THREE.Vector3(from.x, 0, from.z);
  const b = new THREE.Vector3(to.x, 0, to.z);
  for (let i = 0; i < count; i++) {
    const t = (i + 1) / (count + 1);
    const pos = a.clone().lerp(b, t);
    pos.y = 120 + Math.sin(t * Math.PI) * 150 + (i % 2 ? 34 : -18);
    const bend = Math.sin(t * Math.PI * 2) * 90;
    const dir = b.clone().sub(a).normalize();
    pos.x += -dir.z * bend; pos.z += dir.x * bend;
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(34, 3.4, 10, 40),
      new THREE.MeshBasicMaterial({ color: i === 0 ? 0xffd60a : 0x38bdf8 }));
    mesh.position.copy(pos);
    mesh.lookAt(pos.clone().add(dir));
    scene.add(mesh);
    const label = textSprite("RING " + (i + 1), i === 0 ? "#ffd60a" : "#bae6fd", 60);
    label.position.copy(pos).y += 52;
    label.scale.set(150, 20, 1);
    scene.add(label);
    world.rings.push({ mesh, label, pos, done: false, index: i });
  }
  // destination beacon pillar
  if (world.destBeam) scene.remove(world.destBeam);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 520, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd60a, transparent: true, opacity: 0.34,
      side: THREE.DoubleSide, depthWrite: false }));
  beam.position.set(to.x, 270, to.z);
  scene.add(beam);
  world.destBeam = beam;
  const destLabel = textSprite("▼ " + to.name, "#ffd60a", 62);
  destLabel.position.set(to.x, 330, to.z);
  destLabel.scale.set(340, 44, 1);
  scene.add(destLabel);
  world.destLabel = destLabel;
}

// airdrop buoy ring on the water + falling crate
export function buildDropZone(scene, x, z, world, radius = 70) {
  if (world.dropRing) scene.remove(world.dropRing);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 3, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0xa78bfa }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, 4, z);
  scene.add(ring);
  world.dropRing = ring;
  const label = textSprite("▼ AIRDROP ZONE — SPACE", "#c4b5fd", 58);
  label.position.set(x, 120, z);
  label.scale.set(380, 48, 1);
  scene.add(label);
  world.dropLabel = label;
}

// the player's aircraft, rebuilt per chosen type
export function buildPlane(spec) {
  const plane = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.45, metalness: 0.15 });
  const accentMat = new THREE.MeshStandardMaterial({ color: spec.accent, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.1, 17, 12), bodyMat);
  fus.rotation.x = Math.PI / 2; fus.castShadow = true; plane.add(fus);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10), accentMat);
  nose.position.z = -8.4; plane.add(nose);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 5.6),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.4 }));
  cabin.position.set(0, 1.9, -2.4); cabin.castShadow = true; plane.add(cabin);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(27, 0.55, 4.6), bodyMat);
  wing.position.set(0, 2.9, -2.2); wing.castShadow = true; plane.add(wing);
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 4.8), accentMat);
    tip.position.set(s * 13.2, 3.15, -2.2); plane.add(tip);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 8.5, 5), darkMat);
    strut.position.set(s * 4.6, 0.6, -2.2); strut.rotation.z = s * 1.05; plane.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.9, 12), darkMat);
    wheel.rotation.z = Math.PI / 2; wheel.position.set(s * 3.4, -3.1, -2.6);
    wheel.name = "wheel"; plane.add(wheel);
  }
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.45, 3), bodyMat);
  tailWing.position.set(0, 1.1, 8); plane.add(tailWing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 3.6), accentMat);
  fin.position.set(0, 3.4, 8); fin.castShadow = true; plane.add(fin);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(2.16, 1.7, 3.4, 12), accentMat);
  stripe.rotation.x = Math.PI / 2; stripe.position.z = 2.6; plane.add(stripe);
  // mail sacks visible in the back
  for (let i = 0; i < 3; i++) {
    const sack = new THREE.Mesh(new THREE.SphereGeometry(1.25, 8, 7),
      new THREE.MeshStandardMaterial({ color: 0xd6b25e, roughness: 1 }));
    sack.position.set((i - 1) * 1.5, 1.4, 4.6 + (i % 2)); sack.scale.y = 0.8;
    plane.add(sack);
  }
  if (spec.id === "camar") { // amphibian floats
    for (const s of [-1, 1]) {
      const float = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.7, 13, 8), accentMat);
      float.rotation.x = Math.PI / 2; float.position.set(s * 4.4, -3.6, -1);
      plane.add(float);
    }
  }
  if (spec.id === "nuri") { // twin engines on the wing
    for (const s of [-1, 1]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.2, 6.5, 10), accentMat);
      eng.rotation.x = Math.PI / 2; eng.position.set(s * 7.6, 2.2, -3.4);
      plane.add(eng);
    }
  }
  const prop = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.85, 9.6, 0.3), bladeMat);
    blade.rotation.z = (i / 3) * Math.PI * 2;
    prop.add(blade);
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.2, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13,
      side: THREE.DoubleSide }));
  prop.add(disc);
  prop.position.z = -10.6;
  plane.add(prop);
  plane.userData.prop = prop;
  plane.scale.setScalar(1.3);
  return plane;
}
