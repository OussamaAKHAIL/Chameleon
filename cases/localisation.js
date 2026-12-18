// Localisation du brouilleur (repris de lanceur-holographique) : deux cercles au sol
// qui se croisent, puis la mesure du drone qui lève l'ambiguïté. Chargé après commun.js,
// uniquement par le cas barrage. Ne traite que la détection, pas d'arme.

// Le brouilleur reste sur le côté (SIDE) pendant la localisation : les deux cercles se
// croisent en deux points, et la mesure du drone (hors de l'axe) choisit le bon.
const JPOS = new THREE.Vector3(SIDE.x, -1.55, SIDE.z);

const locate = new THREE.Group();
locate.visible = false;
scene.add(locate);

// un cercle par camion : rayon = distance camion → brouilleur
const rings = [
  {color:0x35dcff, start:0.4, src:truck.position},
  {color:0xb48cff, start:2.2, src:truck2.position},
].map(o => {
  o.ring = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 160), flat(o.color, 0.95));
  o.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), flat(o.color, 0.05));
  [o.ring, o.disc].forEach(m => { m.rotation.x = -Math.PI/2; locate.add(m); });
  o.radius = new THREE.Line(new THREE.BufferGeometry().setFromPoints([JPOS, JPOS]),
    new THREE.LineDashedMaterial({color:o.color, dashSize:1.8, gapSize:1.2}));
  o.radius.frustumCulled = false;
  locate.add(o.radius);
  return o;
});

// deuxième point possible (miroir de part et d'autre de la ligne des camions)
const ghost = new THREE.Vector3(0, -1.5, 2*truck.position.z - JPOS.z);
const doubts = [JPOS, ghost].map(p => {
  const s = label("?", "#ffd08a", 0.24, 0.045);
  locate.add(s);
  s.position.copy(p); s.position.y = 1;
  return s;
});

// cible verrouillée sur la vraie position
const lock = new THREE.Group();
lock.position.copy(JPOS);
[2.5, 4.5].forEach(r => {
  const m = new THREE.Mesh(new THREE.RingGeometry(r-0.5, r, 64), flat(0xff4655, 1));
  m.rotation.x = -Math.PI/2; lock.add(m);
});
[[14, 0.4], [0.4, 14]].forEach(([w, d]) => lock.add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), flat(0xff4655, 0.9))));
locate.add(lock);

// mesure du drone : rayon rouge drone → brouilleur
const redRay = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8), flat(0xff3347, 1));
locate.add(redRay);
const rayDir = new THREE.Vector3();

// croix sur la fausse position
const wrong = new THREE.Sprite(cross.material);
wrong.scale.set(0.05, 0.05, 1);
wrong.position.copy(ghost);
locate.add(wrong);

// liaison de mesure drone ↔ brouilleur (points qui voyagent)
const toDrone = makeLink(JPOS, droneTip, 0xff5563, 40);
toDrone.group.visible = false;

function updateLocate(t, e){
  rings.forEach(o => {
    const k = clamp((e - o.start)/1.5, 0, 1);
    const r = Math.hypot(JPOS.x - o.src.x, JPOS.z - o.src.z);
    [o.ring, o.disc].forEach(m => { m.position.set(o.src.x, -1.6, o.src.z); m.scale.setScalar(r); m.visible = k > 0; });
    o.ring.geometry.setDrawRange(0, Math.floor(k*160)*6);
    o.disc.material.opacity = 0.05*k;
    o.radius.visible = k > 0;
    const p = o.radius.geometry.attributes.position;
    p.setXYZ(0, o.src.x, -1.5, o.src.z);
    p.setXYZ(1, o.src.x + (JPOS.x-o.src.x)*k, -1.5, o.src.z + (JPOS.z-o.src.z)*k);
    p.needsUpdate = true;
    o.radius.computeLineDistances();
  });
  const k3 = clamp((e - 4.2)/2.3, 0, 1);
  redRay.visible = k3 > 0;
  rayDir.copy(JPOS).sub(drone.position);
  const len = rayDir.length();
  redRay.position.copy(drone.position).addScaledVector(rayDir, k3/2);
  redRay.quaternion.setFromUnitVectors(UP, rayDir.normalize());
  const thick = camera.position.distanceTo(JPOS)/900;
  redRay.scale.set(thick, Math.max(0.01, len*k3), thick);
  doubts.forEach(d => d.visible = e > 3.5 && e < 6.8);
  wrong.visible = e >= 6.8;
  lock.visible = e > 6.8;
  lock.scale.setScalar(1 + 0.15*Math.sin(t*5));
}

// ===== branchements appelés par le moteur (commun.js) via la config du cas =====
function locEnter(c){
  locate.visible = !!c.locate;
  toDrone.group.visible = !!(c.measure || c.locate);
}
function locFrame(c, t, e){
  if (c.locate) updateLocate(t, e);
  if (c.measure || c.locate) toDrone.update(t, 0.12);
}
function locCamera(view, e, sway){
  if (view !== "locate") return false;
  const [y, z, d, el] = e < 4 ? [0, 8, 290, 1.15] : [0, 0, 380, 1.0];
  orbit(new THREE.Vector3(0, y, z), d*Math.max(1, 1.1/camera.aspect)*zoom, az + sway*0.3, clamp(el + tilt, 0.2, 1.45));
  return true;
}
// pendant la localisation le drone est presque immobile, sauf s'il doit avancer pour départager
function locDroneRate(){
  return !SCENES[current].locate ? 0.09
    : Math.abs(Math.sin(droneAngle)*70 - 6) < 30 ? 0.3 : 0.012;
}
function locMap(h, t){
  const c = SCENES[current];
  if (c.measure && toDrone.group.visible) h.line(drone.position, JPOS, "#ff5563", 1);
  if (!locate.visible) return;
  const e = performance.now()/1000 - sceneStart;
  rings.forEach(o => {
    if (!o.ring.visible) return;
    const q = clamp((e - o.start)/1.5, 0, 1);
    const r = Math.hypot(JPOS.x - o.src.x, JPOS.z - o.src.z)*h.k;
    h.mg.strokeStyle = "#" + o.ring.material.color.getHexString(); h.mg.lineWidth = 1.2;
    h.mg.beginPath(); h.mg.arc(h.X(o.src), h.Y(o.src), r, 0, q*Math.PI*2); h.mg.stroke();
  });
  doubts.forEach(d => { if (d.visible) h.text("?", d.position, "#ffd08a", 3); });
  if (wrong.visible) h.text("✕", ghost, "#ff4655", 3);
  if (redRay.visible) h.line(drone.position, JPOS, "#ff3347", 1);
  if (lock.visible) h.circle(JPOS, 7 + Math.sin(t*5), "#ff4655", false);
}
