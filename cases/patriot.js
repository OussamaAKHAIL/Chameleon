// ============================================================
//  Partie Patriot — reprise du fichier d'exemple (lanceur-holographique).
//  Le lanceur reçoit la position du brouilleur localisé, s'oriente et tire.
//  Illustration holographique stylisée, identique à l'exemple.
//  Chargée après commun.js, uniquement par le cas « barrage ».
// ============================================================

// ----- Lanceur Patriot, construit dans son propre groupe -----
const model = new THREE.Group();
addTo = model;                      // les pièces sans parent explicite vont dans « model »

// Châssis
box(5, 0.18, 1.4, 0, 0.85, 0);
[-0.55, 0.55].forEach(z => box(4.6, 0.22, 0.14, 0, 0.65, z));
for (let x=-2; x<=2; x+=0.5) box(0.08, 0.1, 1.2, x, 0.7, 0);

// Roues
[1.0, 1.95].forEach(x => [-0.85, 0.85].forEach(z => {
  cyl(0.42, 0.3, x, 0.42, z, model, 28).rotation.x = Math.PI/2;
  cyl(0.2, 0.34, x, 0.42, z, model, 10).rotation.x = Math.PI/2;
}));

// Pieds stabilisateurs
[-2.3, 2.45].forEach(x => [-1.6, 1.6].forEach(z => {
  rod([x,0.8,z*0.4], [x,0.8,z], 0.08);
  cyl(0.07, 0.8, x, 0.45, z);
  cyl(0.22, 0.07, x, 0.035, z);
  rod([x,0.2,z], [x,0.75,z*0.45], 0.035);
}));

// Conteneurs de lancement (2×2)
const launcher = new THREE.Group();
launcher.position.set(1.3, 1.4, 0);
launcher.rotation.z = -0.66;
model.add(launcher);
[0.28, 0.86].forEach(y => [-0.44, 0.44].forEach(z => {
  box(3, 0.52, 0.82, -1.2, y, z, launcher);
  for (let x=-2.4; x<=0; x+=0.4) box(0.06, 0.57, 0.87, x, y, z, launcher);
  box(0.04, 0.36, 0.64, -2.72, y, z, launcher);
}));
box(2, 0.1, 1.5, -0.8, -0.04, 0, launcher);

// Supports de la rampe
[-0.5, 0.5].forEach(z => {
  rod([0,0.95,z], [0.2,2.2,z], 0.07);
  box(0.3, 0.45, 0.14, 1.3, 1.15, z);
});

// Caisse d'équipement et échelle
box(1, 0.75, 1.2, -1.85, 1.32, 0);
box(0.7, 0.45, 0.04, -1.85, 1.35, 0.63);
[-0.25, 0.25].forEach(z => rod([-2.55,0.9,z], [-2.95,0.05,z], 0.03));
for (let i=1; i<5; i++) box(0.14, 0.03, 0.5, -2.95+i*0.08, 0.05+i*0.17, 0);

// Mât d'antenne
cyl(0.06, 2.6, -1.1, 2.25, 0.68, model, 8);
cyl(0.015, 1.2, -1.1, 4.15, 0.68, model, 6);
box(0.2, 0.3, 0.2, -1.1, 3.4, 0.68);

// Détails supplémentaires
[1.0, 1.95].forEach(x => [-1.03, 1.03].forEach(z => {
  for (let i=0; i<6; i++){ const a=i*Math.PI/3; cyl(0.03, 0.05, x+Math.cos(a)*0.12, 0.42+Math.sin(a)*0.12, z, model, 8).rotation.x = Math.PI/2; }
}));
[-0.85, 0.85].forEach(z => box(1.9, 0.05, 0.36, 1.48, 0.97, z));
[0.28, 0.86].forEach(y => [-0.44, 0.44].forEach(z => {
  cyl(0.2, 0.05, -2.76, y, z, launcher, 24).rotation.z = Math.PI/2;
  [-0.22, 0.22].forEach(dy => box(2.9, 0.025, 0.025, -1.2, y+dy, z + Math.sign(z)*0.43, launcher));
}));
for (let i=0; i<6; i++) box(0.5, 0.025, 0.02, -2.0, 1.15+i*0.07, 0.66);
[-0.3, 0.3].forEach(z => rod([-2.55,1.25,z], [-2.95,0.45,z], 0.015));
rod([-1.35,1.6,0.45], [-0.2,0.98,0.65], 0.025);
rod([-0.2,0.98,0.65], [1.25,1.3,0.6], 0.025);

// Pièces jaunes à l'intérieur des conteneurs
const mFace = new THREE.MeshBasicMaterial({color:0xffb347, transparent:true, opacity:0.45, depthWrite:false});
const mLine = new THREE.LineBasicMaterial({color:0xffd08a, transparent:true, opacity:0.8});
function piece(geo, x, y, z){
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mFace), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), mLine));
  g.position.set(x,y,z);
  launcher.add(g);
  return g;
}
[0.28, 0.86].forEach(y => [-0.44, 0.44].forEach(z => {
  piece(new THREE.CylinderGeometry(0.15,0.15,2.2,16), -1.15, y, z).rotation.z = Math.PI/2;
  piece(new THREE.ConeGeometry(0.15,0.45,16), -2.475, y, z).rotation.z = Math.PI/2;
  [-1, 1].forEach(k => {
    piece(new THREE.BoxGeometry(0.35,0.09,0.015), -0.22, y+k*0.19, z);
    piece(new THREE.BoxGeometry(0.35,0.015,0.09), -0.22, y, z+k*0.19);
  });
}));

addTo = null;                       // fin des pièces du lanceur
model.position.set(16, -1.7, -46);
scene.add(model);
launcher.rotation.order = "YXZ";

// ----- Cercle de scan sous le lanceur -----
const scan = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 96),
  new THREE.MeshBasicMaterial({color:0x35dcff, transparent:true, side:THREE.DoubleSide}));
scan.rotation.x = -Math.PI/2;
scan.position.set(model.position.x, -1.68, model.position.z);
scene.add(scan);

// ----- Pointe d'antenne + liaison drone → Patriot -----
const tipP = new THREE.Vector3(-1.1, 3.05, 0.68).add(new THREE.Vector3(model.position.x, 0, model.position.z));
const patriotTip = sphere(0xffffff, tipP, 0.14);
const toPatriot = makeLink(droneTip, tipP, 0xffc766, 50);

// ----- Tir : le lanceur s'oriente, puis une trajectoire balistique rejoint le brouilleur -----
const loaded = launcher.children.filter(o => o.children[0] && o.children[0].material === mFace).slice(18, 24);
const shot = new THREE.Group();
loaded.forEach(o => { const c = o.clone(); c.position.sub(new THREE.Vector3(-1.35, 0.86, 0.44)); shot.add(c); });
scene.add(shot);
const trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color:0xffb347}));
trail.frustumCulled = false;
scene.add(trail);
const blast = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14),
  new THREE.MeshBasicMaterial({color:0xffb347, wireframe:true, transparent:true, depthWrite:false}));
blast.position.set(jammer.position.x, 0, jammer.position.z);
scene.add(blast);
const AIM = Math.atan2(jammer.position.z - model.position.z, -(jammer.position.x - model.position.x - 1.3));
const NOSE = new THREE.Vector3(-1, 0, 0);
let path = null;

function resetLaunch(){
  path = null;
  launcher.rotation.y = 0;
  loaded.forEach(o => o.visible = true);
  shot.visible = trail.visible = blast.visible = false;
}

function updateLaunch(e){
  launcher.rotation.y = AIM * smooth(clamp((e - 0.5)/2.5, 0, 1));
  const k = clamp((e - 3.8)/4.5, 0, 1);
  if (e > 3.8 && !path){
    model.updateMatrixWorld(true);
    const start = launcher.localToWorld(new THREE.Vector3(-1.35, 0.86, 0.44));
    const dir = NOSE.clone().applyQuaternion(launcher.getWorldQuaternion(new THREE.Quaternion()));
    const end = new THREE.Vector3(jammer.position.x, 0, jammer.position.z);
    blast.position.copy(end);
    path = new THREE.CubicBezierCurve3(start, start.clone().addScaledVector(dir, 38), end.clone().add(new THREE.Vector3(0, 42, -16)), end);
    loaded.forEach(o => o.visible = false);
  }
  shot.visible = !!path && k < 1;
  trail.visible = !!path;
  if (path){
    const u = Math.pow(k, 1.4);
    path.getPoint(u, shot.position);
    shot.quaternion.setFromUnitVectors(NOSE, path.getTangent(u));
    shot.scale.setScalar(1 + 1.6*clamp(k*4, 0, 1));
    trail.geometry.setFromPoints(Array.from({length:61}, (_, i) => path.getPoint(u*i/60)));
  }
  const hit = e - 8.3;
  blast.visible = hit > 0 && hit < 1.8;
  if (hit > 0){
    blast.scale.setScalar(1 + hit*8);
    blast.material.opacity = Math.max(0, 1 - hit/1.8);
    jammer.visible = jamTip.visible = false;
    waves.forEach(w => w.visible = false);
  }
}

// ----- Crochets appelés par le moteur (commun.js) via la config du cas -----
function patEnter(c){
  model.visible = scan.visible = patriotTip.visible = !!c.patriot;
  toPatriot.group.visible = !!c.connect;
  resetLaunch();
}

function patFrame(c, t, e){
  if (c.connect) toPatriot.update(t, 0.07);
  if (c.launch) updateLaunch(e);
  if (scan.visible){
    const k = (t*0.4) % 1;
    scan.scale.setScalar(1 + k*5);
    scan.material.opacity = 1 - k;
  }
}

function patCamera(view, e, sway){
  const aspect = camera.aspect;
  if (view === "handoff"){
    // centre sur le lanceur : la liaison de données du drone arrive sur son antenne
    orbit(model.position.clone().add(new THREE.Vector3(0, 3, 0)), Math.max(32, 36/aspect)*zoom, az+1.15+sway, 0.26+tilt);
    return true;
  }
  if (view === "launch"){
    if (e < 3.5)
      orbit(model.position.clone().add(new THREE.Vector3(0,3,0)), Math.max(24, 24/aspect)*zoom, az+0.9, 0.4+tilt);
    else
      orbit(new THREE.Vector3(6,11,-11), Math.max(125, 170/aspect)*zoom, az+1.35, 0.2+tilt);
    return true;
  }
  if (view === "patriot"){
    orbit(model.position.clone().add(new THREE.Vector3(0,3,0)), Math.max(17, 17/aspect)*zoom, az+0.45+sway, 0.24+tilt);
    return true;
  }
  return false;
}

function patMap(h, t){
  const c = SCENES[current];
  if (toPatriot.group.visible) h.flow(drone.position, model.position, "#ffc766", 0.2);
  if (model.visible){ h.vehicle(model, "#ffc766", 10, 7); h.text("PATRIOT", model.position, "#ffd08a", -8); }
  if (trail.visible && path){
    const u = Math.pow(clamp((performance.now()/1000 - sceneStart - 3.8)/4.5, 0, 1), 1.4);
    h.mg.strokeStyle = "#ffb347"; h.mg.lineWidth = 2; h.mg.beginPath();
    for (let i=0; i<=30; i++){ const p = path.getPoint(u*i/30); i ? h.mg.lineTo(h.X(p), h.Y(p)) : h.mg.moveTo(h.X(p), h.Y(p)); }
    h.mg.stroke();
    if (shot.visible) h.circle(shot.position, 3, "#fff1a8", true);
  }
  if (blast.visible) h.circle(blast.position, blast.scale.x*h.k, "#ffb347", true, blast.material.opacity);
  if (c.launch && !jammer.visible) h.flow(truck.position, truck2.position, "#bff6ff", 0.12, 7);
}
