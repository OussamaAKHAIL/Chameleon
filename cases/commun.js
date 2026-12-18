// Code partagé par les quatre cas : modèles 3D, canaux, caméra, carte et navigation.
// Les textes et l'ordre des diapositives se règlent en haut de chaque fichier cas-*.html.
document.body.insertAdjacentHTML("afterbegin", `
<header><small id="num"></small><h1 id="title">Chargement…</h1><p id="desc"></p></header>
<canvas id="map" aria-label="Carte vue de dessus"></canvas>
<div id="gauge" class="panel" hidden>Signal du brouilleur (simulation)<b id="dbm"></b><div id="bars"></div><div id="nums"></div>Puissance reçue par canal</div>
<div id="info" class="panel" hidden></div>
<footer>
  <div class="row" id="scenes"><button id="prev">◀</button><button id="next">▶</button></div>
  <div class="row" id="views">
    <button data-view="ground">Vue au sol</button>
    <button data-view="spectrum">Vue des canaux</button>
    <button data-view="all">Vue d'ensemble</button>
    <button id="save">⬇ GLB</button>
  </div>
</footer>`);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 3000);
const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.prepend(renderer.domElement);

const face = new THREE.MeshBasicMaterial({color:0x0a8fc4, transparent:true, opacity:0.19, depthWrite:false});
const line = new THREE.LineBasicMaterial({color:0x35dcff, transparent:true, opacity:0.55});
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const smooth = k => k*k*(3 - 2*k);

let addTo = null;
function part(geo, x, y, z, parent){
  parent = parent || addTo || scene;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, face), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), line));
  g.position.set(x,y,z);
  parent.add(g);
  return g;
}
const box = (w,h,d,x,y,z,p) => part(new THREE.BoxGeometry(w,h,d), x,y,z,p);
const cyl = (r,h,x,y,z,p,s=20) => part(new THREE.CylinderGeometry(r,r,h,s), x,y,z,p);
function rod(a, b, r, p){
  p = p || addTo || scene;
  const va = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(va);
  const g = cyl(r, dir.length(), 0,0,0, p, 8);
  g.position.copy(va).addScaledVector(dir, 0.5);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), dir.normalize());
}

// ===== Camion militaire 8×8 (avant vers -x) =====
const truck = new THREE.Group();

// Cabine inclinée
const shape = new THREE.Shape();
[[-2,1.15],[-2,3],[-3.45,3],[-3.95,2.1],[-4.05,1.55],[-3.5,1.15]].forEach(([x,y],i) => i ? shape.lineTo(x,y) : shape.moveTo(x,y));
part(new THREE.ExtrudeGeometry(shape, {depth:2.2, bevelEnabled:false}), 0, 0, -1.1, truck);
[-0.52, 0.52].forEach(z => {
  box(0.03, 0.82, 0.94, -3.71, 2.56, z, truck).rotation.z = -0.507;
  rod([-3.93,2.16,z+0.25], [-3.68,2.6,z-0.2], 0.012, truck);
});
[-1.12, 1.12].forEach(z => {
  box(0.82, 0.6, 0.02, -2.85, 2.5, z, truck);
  box(0.95, 1.55, 0.015, -2.82, 2.05, z, truck);
  box(0.18, 0.04, 0.05, -2.45, 2.05, z, truck);
  rod([-3.55,2.85,z], [-3.8,2.75,z*1.25], 0.015, truck);
  box(0.06, 0.45, 0.2, -3.8, 2.55, z*1.25, truck);
  [0.55, 0.9].forEach(y => box(0.4, 0.05, 0.18, -2.3, y, z*0.95, truck));
});
for (let i=0; i<5; i++) box(0.08, 0.07, 0.12, -3.38, 3.05, -0.8+i*0.4, truck);
box(0.3, 0.3, 2.3, -3.9, 1.2, 0, truck);
[-0.85, 0.85].forEach(z => cyl(0.13, 0.08, -4.08, 1.55, z, truck, 12).rotation.z = Math.PI/2);

// Châssis, radiateur, réservoir et plateau
[-0.55, 0.55].forEach(z => box(7.6, 0.25, 0.16, 0.4, 1.0, z, truck));
box(0.95, 1.3, 2.1, -1.4, 1.85, 0, truck);
[-1.07, 1.07].forEach(z => { for (let i=0; i<10; i++) box(0.75, 0.03, 0.02, -1.4, 1.35+i*0.11, z, truck); });
box(0.8, 0.5, 2.0, -0.45, 1.4, 0, truck);
cyl(0.45, 1.9, -0.4, 2.1, 0, truck, 24).rotation.x = Math.PI/2;
[-0.98, 0.98].forEach(z => cyl(0.3, 0.06, -0.4, 2.1, z, truck, 24).rotation.x = Math.PI/2);
box(3.6, 0.12, 2.2, 2.35, 1.4, 0, truck);
[-1.07, 1.07].forEach(z => box(3.6, 0.35, 0.06, 2.35, 1.63, z, truck));
box(0.08, 0.7, 2.2, 0.55, 1.8, 0, truck);

// Roue de secours sur le dessus
const spare = part(new THREE.TorusGeometry(0.62, 0.2, 10, 32), -1.05, 2.85, 0, truck);
spare.rotation.x = Math.PI/2;
box(0.12, 0.45, 2.0, -1.05, 2.65, 0, truck);

// Huit roues
[-1.45, -0.1, 2.3, 3.65].forEach(x => [-1.1, 1.1].forEach(z => {
  part(new THREE.TorusGeometry(0.46, 0.18, 10, 28), x, 0.64, z, truck);
  cyl(0.3, 0.3, x, 0.64, z, truck, 16).rotation.x = Math.PI/2;
  cyl(0.11, 0.42, x, 0.64, z, truck, 8).rotation.x = Math.PI/2;
}));

// Antennes
box(0.35, 0.2, 0.35, 0.25, 2.65, 0.75, truck);
rod([0.25,1.4,0.75], [0.25,2.6,0.75], 0.05, truck);
cyl(0.05, 0.5, 0.25, 3.0, 0.75, truck, 8);
cyl(0.018, 1.5, 0.25, 4.0, 0.75, truck, 6);
box(0.2, 0.2, 0.2, 0.25, 2.55, -0.75, truck);
rod([0.25,1.4,-0.75], [0.25,2.5,-0.75], 0.04, truck);
cyl(0.015, 1.4, 0.25, 3.35, -0.75, truck, 6);

const truck2 = truck.clone();
const jammer = truck.clone();
truck.position.set(-36, -1.7, 6);
truck.rotation.y = 0.35;
truck2.position.set(36, -1.7, 6);
truck2.rotation.y = Math.PI - 0.35;

// Camion brouilleur (rouge)
const redFace = new THREE.MeshBasicMaterial({color:0xff2a3c, transparent:true, opacity:0.19, depthWrite:false});
const redLine = new THREE.LineBasicMaterial({color:0xff4655, transparent:true, opacity:0.6});
const dish = part(new THREE.SphereGeometry(1.1, 18, 6, 0, Math.PI*2, 0, Math.PI/3), 2.4, 3.9, 0, jammer);
dish.rotation.x = 0.9;
rod([2.4,1.4,0], [2.4,3.0,0], 0.1, jammer);
[1.2, 3.6].forEach(x => cyl(0.04, 2.4, x, 2.6, 0.8, jammer, 8));
jammer.traverse(o => { if (o.isMesh) o.material = redFace; else if (o.isLineSegments) o.material = redLine; });
jammer.position.set(0, -1.7, 24);
jammer.rotation.y = 0.35;

// Réseau d'antennes à quatre panneaux sur le plateau des deux camions alliés
[truck, truck2].forEach(v => {
  rod([2.4,1.4,0], [2.4,3.3,0], 0.1, v);
  for (let i=0; i<4; i++){
    const side = new THREE.Group();
    side.position.set(2.4, 3.9, 0);
    side.rotation.y = i*Math.PI/2;
    v.add(side);
    const panel = box(0.08, 1.2, 1.2, 0.72, 0, 0, side);
    panel.rotation.z = 0.15;
    for (let a=-1; a<=1; a++) for (let b=-1; b<=1; b++) box(0.05, 0.22, 0.22, 0.06, a*0.36, b*0.36, panel);
  }
});
scene.add(truck, truck2, jammer);

// ===== Sol infini =====
const ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.ShaderMaterial({
  transparent:true, depthWrite:false, extensions:{derivatives:true},
  vertexShader:`varying vec3 w; void main(){ vec4 p = modelMatrix*vec4(position,1.0); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }`,
  fragmentShader:`varying vec3 w;
    float grid(float c){ vec2 q = w.xz/c; vec2 g = abs(fract(q-0.5)-0.5)/fwidth(q); return 1.0-min(min(g.x,g.y),1.0); }
    void main(){
      float d = distance(w, cameraPosition);
      float minor = grid(2.5)*(1.0-smoothstep(60.0,320.0,d));
      float major = grid(25.0)*(1.0-smoothstep(250.0,1300.0,d));
      vec3 col = mix(vec3(0.05,0.18,0.26), vec3(0.09,0.33,0.43), major);
      gl_FragColor = vec4(col, max(minor*0.8, major*0.9));
    }`
}));
ground.rotation.x = -Math.PI/2;
ground.position.y = -1.7;
ground.renderOrder = -1;
scene.add(ground);

// même cercle pulsé sous les deux camions
const truckScans = [truck, truck2].map(v => {
  const c = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 96),
    new THREE.MeshBasicMaterial({color:0x35dcff, transparent:true, side:THREE.DoubleSide}));
  c.rotation.x = -Math.PI/2;
  c.position.set(v.position.x, -1.68, v.position.z);
  scene.add(c);
  return c;
});

const UP = new THREE.Vector3(0,1,0);
const tipOf = (v, x, y, z) => new THREE.Vector3(x, y, z).applyAxisAngle(UP, v.rotation.y).add(v.position);
// données : réseau de panneaux ; contrôle et bande basse : antenne fouet ; brouilleur : parabole
const tipA = tipOf(truck, 2.4, 4.6, 0);
const tipB = tipOf(truck2, 2.4, 4.6, 0);
const whipA = tipOf(truck, 0.25, 4.75, 0.75);
const whipB = tipOf(truck2, 0.25, 4.75, 0.75);
const dishTip = () => tipOf(jammer, 2.4, 3.9, 0);
const SIDE = jammer.position.clone(), AXIS = new THREE.Vector3(0, -1.7, tipA.z);   // à côté / entre les camions
const tipJ = dishTip();
const dotGeo = new THREE.SphereGeometry(1, 10, 8);
const sphere = (color, p, r) => {
  const m = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({color}));
  m.scale.setScalar(r); m.position.copy(p); scene.add(m); return m;
};
sphere(0xffffff, tipA, 0.14); sphere(0xffffff, tipB, 0.14);
const jamTip = sphere(0xff4655, tipJ, 0.16);

// ===== Drone relais (voilure fixe) =====
const drone = new THREE.Group();
cyl(0.24, 2.4, 0, 0, 0, drone, 10).rotation.z = Math.PI/2;
part(new THREE.SphereGeometry(0.3, 12, 8), -1.2, 0.04, 0, drone);
part(new THREE.ConeGeometry(0.24, 0.5, 10), 1.45, 0, 0, drone).rotation.z = -Math.PI/2;
box(0.55, 0.05, 4.6, -0.1, 0.08, 0, drone);
[-2.3, 2.3].forEach(z => box(0.35, 0.3, 0.04, -0.05, 0.22, z, drone));
[-1, 1].forEach(k => box(0.35, 0.04, 0.95, 1.25, 0.34, k*0.36, drone).rotation.x = -k*0.7);
part(new THREE.SphereGeometry(0.17, 10, 8), -0.85, -0.3, 0, drone);
const prop = new THREE.Group();
prop.position.x = 1.75;
drone.add(prop);
box(0.03, 1.0, 0.09, 0, 0, 0, prop);
drone.scale.setScalar(1.035);
// Repère visible quand le drone est loin
const mc = document.createElement("canvas"); mc.width = mc.height = 128;
const mx = mc.getContext("2d");
mx.strokeStyle = mx.fillStyle = "#9dffd9"; mx.lineWidth = 5;
mx.strokeRect(34, 34, 60, 60);
mx.font = "bold 24px sans-serif"; mx.textAlign = "center"; mx.fillText("DRONE", 64, 122);
const marker = new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(mc), transparent:true, depthTest:false, sizeAttenuation:false}));
marker.scale.set(0.06, 0.06, 1);
drone.rotation.order = "YXZ";
scene.add(drone, marker);


const droneTip = new THREE.Vector3();
let droneAngle = 0.9, droneClock = 0;
marker.renderOrder = 5;

// ===== Liaisons : ligne + points qui voyagent de a vers b =====
function makeLink(a, b, color, count){
  const mat = () => new THREE.LineBasicMaterial({color, transparent:true, opacity:0.45});
  const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), mat());
  wire.frustumCulled = false;
  const dots = Array.from({length:count}, (_, i) => {
    const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({color}));
    d.userData = {size:0.06 + Math.random()*0.07, offset:(i + Math.random()*0.7)/count};
    return d;
  });
  const group = new THREE.Group();
  group.add(wire, ...dots);
  scene.add(group);
  const wp = new THREE.Vector3();
  return {group, update(t, speed){
    const p = wire.geometry.attributes.position;
    p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true;
    dots.forEach(d => {
      d.position.lerpVectors(a, b, (d.userData.offset + t*speed) % 1);
      d.scale.setScalar(d.userData.size * Math.max(1, d.getWorldPosition(wp).distanceTo(camera.position)/45));
    });
  }};
}
const up = makeLink(tipA, droneTip, 0x7dffcf, 50);
const down = makeLink(droneTip, tipB, 0x7dffcf, 50);

// ===== Dix canaux de fréquence entre les deux camions =====
const N = 10, STEP = 2.6;
const rise = u => smooth(clamp(u/0.2, 0, 1)) * smooth(clamp((1-u)/0.2, 0, 1));
const onLane = (c, u, out=new THREE.Vector3()) => {
  out.lerpVectors(tipA, tipB, u);
  out.y += (2.5 + c*STEP)*rise(u);
  return out;
};
// bande basse : deux segments, sous les dix canaux
const onLow = (c, u, out=new THREE.Vector3()) => {
  out.lerpVectors(whipA, whipB, u);
  out.y += (0.6 + c*1.0)*rise(u);
  return out;
};
const labels = [];
function label(text, color, w=0.24, h=0.045){
  const c = document.createElement("canvas"); c.width = 512; c.height = Math.round(512*h/w);
  const g = c.getContext("2d");
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c), transparent:true, depthTest:false, sizeAttenuation:false}));
  sp.scale.set(w, h, 1);
  sp.renderOrder = 5;
  sp.userData.write = (str, col) => {
    if (sp.userData.key === str+col) return;
    sp.userData.key = str+col;
    g.clearRect(0, 0, c.width, c.height);
    g.font = "bold 44px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 8; g.strokeStyle = "#03060d"; g.strokeText(str, 256, c.height/2);
    g.fillStyle = col; g.fillText(str, 256, c.height/2);
    sp.material.map.needsUpdate = true;
  };
  sp.userData.write(text, color);
  scene.add(sp);
  labels.push({sp, w, h});
  return sp;
}
class Lane extends THREE.Curve {
  constructor(path, c, from=0, to=1){ super(); Object.assign(this, {path, c, from, to}); }
  getPoint(u, out){ return this.path(this.c, this.from + (this.to-this.from)*u, out); }
}
const tube = (path, c, r, color, opacity, from, to) => {
  const m = new THREE.Mesh(new THREE.TubeGeometry(new Lane(path, c, from, to), 80, r, 8), new THREE.MeshBasicMaterial({color, transparent:true, opacity, depthWrite:false}));
  scene.add(m); return m;
};
const wireOf = (path, c, color, opacity) => {
  const w = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({length:81}, (_, i) => path(c, i/80))),
    new THREE.LineBasicMaterial({color, transparent:true, opacity}));
  scene.add(w); return w;
};
const lanes = Array.from({length:N}, (_, c) => {
  const tag = label(String(c+1), "#7fe9ff", 0.16, 0.03);
  tag.position.copy(onLane(c, 0.27)).y += 0.1;
  return {wire:wireOf(onLane, c, 0x35dcff, 0.3), tag, live:tube(onLane, c, 0.16, 0xbff6ff, 0.55), jam:tube(onLane, c, 0.55, 0xff3347, 0.3, 0.2, 0.8)};
});
const axis = label("CANAUX DE FRÉQUENCE", "#c4f4ff", 0.2, 0.03);
axis.position.copy(onLane(N-1, 0.27)).y += 3.4;
// brouilleur étroit : un seul tube qui peut glisser d'un canal à l'autre
const jamTube = tube(onLane, 0, 0.55, 0xff3347, 0.3, 0.2, 0.8);

const lows = [0, 1].map(c => ({wire:wireOf(onLow, c, 0xffc766, 0.4), live:tube(onLow, c, 0.24, 0xffc766, 0.75)}));
const lowTag = label("BANDE BASSE", "#ffd08a", 0.2, 0.03);
lowTag.position.copy(onLow(0, 0.27)).y -= 1.6;

// paquets de données
const data = Array.from({length:30}, (_, i) => {
  const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({color:0xbff6ff}));
  d.userData = {offset:(i + Math.random()*0.7)/30, size:0.08 + Math.random()*0.07};
  scene.add(d); return d;
});
const noise = Array.from({length:120}, () => {
  const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({color:0xff4655}));
  scene.add(d); return d;
});
const aim = onLane(0, 0.5);
const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.35, 1, 16, 1, true),
  new THREE.MeshBasicMaterial({color:0xff3347, transparent:true, opacity:0.22, side:THREE.DoubleSide, depthWrite:false}));
scene.add(beam);
// faisceau large : pyramide entre la parabole et toute la bande couverte
const fanGeo = new THREE.BufferGeometry().setFromPoints(Array.from({length:5}, () => new THREE.Vector3()));
fanGeo.setIndex([0,1,2, 0,2,3, 0,3,4, 0,4,1]);
const fan = new THREE.Mesh(fanGeo, new THREE.MeshBasicMaterial({color:0xff3347, transparent:true, side:THREE.DoubleSide, depthWrite:false}));
fan.frustumCulled = false;
scene.add(fan);
const probe = makeLink(tipJ, aim, 0xff5563, 16);

const xc = document.createElement("canvas"); xc.width = xc.height = 64;
const cx = xc.getContext("2d");
cx.strokeStyle = "#ff4655"; cx.lineWidth = 9;
cx.beginPath(); cx.moveTo(12,12); cx.lineTo(52,52); cx.moveTo(52,12); cx.lineTo(12,52); cx.stroke();
const cross = new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(xc), depthTest:false, sizeAttenuation:false}));
cross.scale.set(0.035, 0.035, 1);
scene.add(cross);

// canal affiché au-dessus de chaque camion : toujours le même des deux côtés
const strips = [tipA, tipB].map(p => { const s = label("", "#fff", 0.26, 0.04); s.userData.tip = p; return s; });

// Ondes de brouillage
const waves = [0,1,2,3].map(() => {
  const w = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 8, 0, Math.PI*2, 0, Math.PI/2),
    new THREE.MeshBasicMaterial({color:0xff3347, wireframe:true, transparent:true, depthWrite:false}));
  w.position.set(jammer.position.x, -1.68, jammer.position.z);
  scene.add(w);
  return w;
});

// ===== Canal de contrôle : proposition puis confirmation =====
const control = makeLink(whipA, whipB, 0xffc766, 0);
const order = sphere(0xffc766, whipA, 0.4);
const orderTag = label("", "#ffd08a", 0.3, 0.045);

// ===== Écran holographique au-dessus du camion 2 =====
const screenAt = new THREE.Vector3(truck2.position.x - 6, 13.5, truck2.position.z - 1);
const SW = 20, SH = 11.5;
const sc = document.createElement("canvas"); sc.width = 800; sc.height = 460;
const sg = sc.getContext("2d");
const screenTex = new THREE.CanvasTexture(sc);
const holo = new THREE.Group();
holo.position.copy(screenAt);
holo.add(new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({map:screenTex, transparent:true, opacity:0.95, side:THREE.DoubleSide})));
box(SW+0.4, SH+0.4, 0.2, 0, 0, -0.15, holo);
scene.add(holo);
const rays = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(
  [[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([x,y]) => [whipB, screenAt.clone().add(new THREE.Vector3(x*SW/2, y*SH/2, 0))])),
  new THREE.LineBasicMaterial({color:0x35dcff, transparent:true, opacity:0.3}));
scene.add(rays);
const verdict = label("", "#ff6b78", 0.3, 0.06);
verdict.position.copy(screenAt).add(new THREE.Vector3(-6, -SH/2 - 2, 0));

const write = (str, x, y, color="#c4f4ff", size=22, align="center") => {
  sg.fillStyle = color; sg.font = `bold ${size}px system-ui, sans-serif`; sg.textAlign = align; sg.fillText(str, x, y);
};
const sideways = (str, x, y) => { sg.save(); sg.translate(x, y); sg.rotate(-Math.PI/2); write(str, 0, 0); sg.restore(); };

const noiseMap = Array.from({length:90*40}, () => Math.random());
const BOARDS = {
  // spectrogramme : temps en horizontal, fréquence en vertical, 12 s affichées
  spectre(e, c){
    const L = 62, T = 14, W = 724, H = 396, cols = 90, rows = 40, span = 12;
    const now = Math.floor(e/span*cols);
    for (let i=0; i<cols; i++){
      const when = e - (cols-1-i)/cols*span;
      const b = bandAt(c, when), hop = c.send && !c.send(when) ? -9 : c.plan(wrap(c.hop(when)));
      for (let j=0; j<rows; j++){
        const f = (rows-j-0.5)/4 - 0.5, n = noiseMap[((i+now+9000)%cols)*rows + j];
        const red = b && (b.hi > b.lo ? f > b.lo-0.5 && f < b.hi+0.5 : Math.abs(f-b.lo) < 0.3);
        sg.fillStyle = red ? `rgba(255,70,85,${(0.65+n*0.35)*(0.4+0.6*b.power)})`
          : Math.round(f) === hop ? `rgba(53,220,255,${0.45+n*0.4})` : `rgba(39,130,180,${n*0.28})`;
        sg.fillRect(L + i*W/cols, T + j*H/rows, W/cols+0.5, H/rows+0.5);
      }
    }
    for (let k=0; k<N; k++) write(k+1, 45, T + (N-1-k+0.5)*H/N + 8, "#7fe9ff");
    write("temps →", L+W/2, 446); sideways("fréquence →", 20, T+H/2);
    if (e > 3.5 && c.marks){
      sg.save(); sg.beginPath(); sg.rect(L, T, W, H); sg.clip();
      sg.strokeStyle = "#fff"; sg.lineWidth = 3.5 + Math.sin(e*5);
      c.marks(e).forEach(poly => {
        sg.beginPath();
        poly.forEach(([when, f]) => sg.lineTo(L + W*(1-(e-when)/span), T + H*(1-(f+0.5)/N)));
        sg.closePath(); sg.stroke();
      });
      sg.restore();
    }
  },
  // mélange des blocs puis réparation
  fec(e){
    const mixed = [1,5,9,2,6,10,3,7,11,4,8,12], plain = Array.from({length:12}, (_, i) => i+1), lost = [2,6,10];
    const row = (name, y, list, from, style) => {
      const k = clamp((e-from)/1.2, 0, 1);
      if (!k) return;
      write(name, 24, y+35, "#c4f4ff", 22, "left");
      list.forEach((b, i) => {
        if (i/12 > k) return;
        const x = 208 + i*47 + Math.floor(i/4)*(list === plain ? 8 : 0), s = style(b);
        sg.globalAlpha = 0.85; sg.fillStyle = s; sg.fillRect(x, y, 41, 54); sg.globalAlpha = 1;
        write(s === "#ff4655" ? "✕" : b, x+20, y+35, "#03111c");
      });
    };
    const hit = e > 4.2;
    row("Message", 30, plain, 0.3, () => "#35dcff");
    row("Mélangé", 138, mixed, 2, b => hit && lost.includes(b) ? "#ff4655" : "#35dcff");
    if (hit){ sg.strokeStyle = "#ff4655"; sg.lineWidth = 4; sg.strokeRect(344, 130, 145, 70); write("brouillage", 416, 224, "#ff8a94", 20); }
    row("Remis en ordre", 246, plain, 6, b => lost.includes(b) ? "#ff4655" : "#35dcff");
    row("Réparé", 354, plain, 8.5, b => lost.includes(b) ? "#7dffcf" : "#35dcff");
  },
  // étalement de spectre : étroit, étalé sous le bruit, puis resserré
  etalement(e){
    const L = 60, B = 400, W = 715, a = smooth(clamp((e-2.5)/1.8, 0, 1)), b = smooth(clamp((e-6)/1.8, 0, 1));
    const width = 0.035 + a*(1-b)*0.36, height = b > 0 ? 45 + b*260 : 165 - a*120;
    const curve = (fn, color, alpha) => {
      sg.beginPath(); sg.moveTo(L, B);
      for (let i=0; i<=240; i++) sg.lineTo(L + W*i/240, B - fn(i/240, i));
      sg.lineTo(L+W, B); sg.closePath();
      sg.globalAlpha = alpha; sg.fillStyle = color; sg.fill(); sg.globalAlpha = 1; sg.strokeStyle = color; sg.lineWidth = 2; sg.stroke();
    };
    const shift = Math.floor(e*12)*7;
    curve((x, i) => 175*(1 - 0.45*b) + noiseMap[(i + shift)%3600]*26, "#ff4655", 0.22);
    curve(x => height*Math.exp(-Math.pow((x-0.5)/width, 4)), "#7fe9ff", 0.5);
    write(b > 0.5 ? "Signal resserré par le code" : a > 0.5 ? "Signal étalé sur toute la bande" : "Signal étroit, noyé dans le bruit", L+W/2, 44, "#c4f4ff", 26);
    write("bruit du brouilleur", L+W-12, B - 212 + 79*b, "#ff8a94", 20, "right");
    write("fréquence →", L+W/2, 440); sideways("puissance →", 30, 220);
  }
};
function drawScreen(e, c){
  sg.fillStyle = "#03101c"; sg.fillRect(0, 0, 800, 460);
  BOARDS[c.screen](e, c);
  screenTex.needsUpdate = true;
}

// ===== Diagramme d'antenne : lobe vers le partenaire, creux vers le brouilleur =====
const flat = (color, opacity) => new THREE.MeshBasicMaterial({color, transparent:true, opacity, side:THREE.DoubleSide, depthWrite:false});
const near = (a, b, w) => { const d = Math.atan2(Math.sin(a-b), Math.cos(a-b)); return Math.exp(-d*d/(w*w)); };
function makePatterns(jam){
  return [[tipA, tipB], [tipB, tipA]].map(([me, mate]) => {
    const toMate = Math.atan2(mate.z-me.z, mate.x-me.x), toJam = Math.atan2(jam.z-me.z, jam.x-me.x);
    const pts = Array.from({length:241}, (_, i) => {
      const a = i/240*Math.PI*2;
      const r = 1 + (8 + 22*near(a, toMate, 0.42)) * (1 - near(a, toJam, 0.13));
      return new THREE.Vector3(Math.cos(a)*r, 0, Math.sin(a)*r);
    });
    const group = new THREE.Group();
    group.position.set(me.x, -1.5, me.z);
    const fill = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), ...pts]);
    fill.setIndex(Array.from({length:240}, (_, i) => [0, i+1, i+2]).flat());
    const edge = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color:0x7dffcf}));
    group.add(new THREE.Mesh(fill, flat(0x7dffcf, 0.16)), edge);
    scene.add(group);
    // le signal du brouilleur s'éteint au fond du creux
    const stop = new THREE.Vector3(me.x, -1.4, me.z).lerp(new THREE.Vector3(jam.x, -1.4, jam.z), 0.1);
    const ray = makeLink(tipJ, stop, 0xff5563, 18);
    const end = new THREE.Sprite(cross.material);
    end.scale.set(0.03, 0.03, 1); end.position.copy(stop); scene.add(end);
    return {group, pts, me, ray, end, stop};
  });
}
const patternSide = makePatterns(tipJ);
jammer.position.copy(AXIS);
const patternAxis = makePatterns(dishTip());
jammer.position.copy(SIDE);

// ===== Suite de canaux partagée (même calcul dans les deux camions) =====
// ok(canal, saut) permet d'écarter des canaux ; saut = -1 : le canal peut-il servir un jour ?
function sequence(start, seed, ok=() => true){
  const rnd = () => (seed = (seed*16807) % 2147483647) / 2147483647;
  const refill = () => Array.from({length:N}, (_, i) => i).filter(c => ok(c, -1));
  const s = start.slice();
  let bag = refill();
  while (s.length < 4000){
    const fresh = c => c !== s[s.length-1] && c !== s[s.length-2] && ok(c, s.length);
    let pick = bag.filter(fresh);
    if (!pick.length){ bag = refill(); pick = bag.filter(fresh); }
    const c = pick[Math.floor(rnd()*pick.length)];
    bag.splice(bag.indexOf(c), 1); s.push(c);
    if (!bag.length) bag = refill();
  }
  return s;
}
const FIRST = [2,7,4,0,8,5,1,9,3,6];
const planBase = sequence(FIRST, 2026);
const plan7 = sequence(FIRST.filter(c => c !== 4), 77, c => c !== 4);      // sans le canal 5
const wrap = i => i < 0 ? i + 40 : i;
// bande couverte par le brouilleur : {lo, hi, power} en numéros de canal, ou null
const bandAt = (c, e) => c.jam ? (c.band || CASE.band)(e) : null;
const levelAt = (b, i) => !b ? 0 : b.hi > b.lo ? (i >= b.lo-0.5 && i <= b.hi+0.5 ? b.power : 0) : (Math.abs(i-b.lo) < 0.5 ? b.power : 0);

// ===== Scénario : textes du haut du fichier + animation de chaque diapositive =====
let CASE = null, SCENES = [], sceneStart = 0;
const HOME = 0.02;
let current = 0, az = HOME, tilt = 0, zoom = 1, pinch = 0, view = "ground", first = true, switched = false;

function setView(v){
  view = v;
  az = v === "drone" ? 0 : HOME; tilt = 0; zoom = 1;
  document.querySelectorAll("[data-view]").forEach(o => o.classList.toggle("on", o.dataset.view === v));
}
function setScene(i){
  current = clamp(i, 0, SCENES.length-1);
  const c = SCENES[current];
  num.textContent = "SCÈNE " + (current+1) + " / " + SCENES.length;
  title.textContent = c.title;
  sceneStart = performance.now()/1000;
  switched = false;
  jammer.position.copy(c.axis ? AXIS : SIDE);
  tipJ.copy(dishTip()); jamTip.position.copy(tipJ);
  waves.forEach(w => { w.visible = !!c.jam; w.position.set(jammer.position.x, -1.68, jammer.position.z); });
  jammer.visible = jamTip.visible = !!c.jam;
  drone.visible = !!(c.relay || c.drone);
  up.group.visible = down.group.visible = !!c.relay;
  views.querySelectorAll("[data-view=drone]").forEach(b => b.hidden = !c.relay);
  gauge.hidden = !c.gauge;
  info.hidden = !c.panel;
  if (c.panel) info.replaceChildren(...c.panel.map((text, j) => {
    const o = document.createElement(j ? "div" : "strong");
    o.textContent = (j ? "▸ " : "") + text;
    return o;
  }));
  if (CASE.enter) CASE.enter(c);
  document.querySelectorAll("[data-scene]").forEach((o, j) => o.classList.toggle("on", j === current));
  setView(c.view);
}

const pointers = new Map(), el = renderer.domElement;
const spread = () => { const [a,b] = [...pointers.values()]; return Math.hypot(a.x-b.x, a.y-b.y); };
el.onpointerdown = e => { el.setPointerCapture(e.pointerId); pointers.set(e.pointerId, {x:e.clientX,y:e.clientY}); if (pointers.size===2) pinch = spread(); };
el.onpointerup = el.onpointercancel = e => pointers.delete(e.pointerId);
el.onpointermove = e => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  if (pointers.size===1){ az -= (e.clientX-p.x)*0.01; tilt = clamp(tilt+(e.clientY-p.y)*0.006, -0.3, 0.9); }
  p.x = e.clientX; p.y = e.clientY;
  if (pointers.size===2){ const d = spread(); zoom = clamp(zoom*pinch/d, 0.12, 2); pinch = d; }
};
el.addEventListener("wheel", e => { e.preventDefault(); zoom = clamp(zoom*(1+e.deltaY*0.001), 0.12, 2); }, {passive:false});

prev.onclick = () => setScene(current-1);
next.onclick = () => setScene(current+1);
addEventListener("keydown", e => {
  if (e.key === "ArrowRight") setScene(current+1);
  if (e.key === "ArrowLeft") setScene(current-1);
});
document.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { switched = true; setView(b.dataset.view); });
for (let i=0; i<N; i++){
  bars.append(document.createElement("i"));
  const s = document.createElement("span"); s.textContent = i+1; nums.append(s);
}

const goalPos = new THREE.Vector3(), goalLook = new THREE.Vector3(), look = new THREE.Vector3();
function orbit(target, dist, angle, elev){
  goalLook.copy(target);
  goalPos.set(Math.sin(angle)*Math.cos(elev), Math.sin(elev), Math.cos(angle)*Math.cos(elev))
    .multiplyScalar(dist).add(target);
}
let last = 0;
function updateCamera(t, e){
  const c = SCENES[current], sway = pointers.size ? 0 : Math.sin(t*0.25)*0.1;
  // certaines diapositives changent de vue en cours de route, sauf si l'utilisateur a déjà choisi
  if (c.then && !switched && e > c.then[0]){ switched = true; setView(c.then[1]); }
  if (view === "all" && (c.relay || c.drone)){
    orbit(new THREE.Vector3(0, 3 + 68*clamp((zoom-0.12)/0.88, 0, 1), 0), Math.max(340, 210/camera.aspect)*zoom, az+sway, 0.05+tilt);
  } else if (view === "all"){
    orbit(new THREE.Vector3(0, 4, 4), Math.max(170, 190/camera.aspect)*zoom, az+sway, 0.42+tilt);
  } else if (view === "ground"){
    orbit(new THREE.Vector3(0, 10, 4), Math.max(104, 128/camera.aspect)*zoom, az+sway, 0.12+tilt*0.5);
  } else if (view === "spectrum"){
    orbit(new THREE.Vector3(-2, 12.5, 6), Math.max(76, 88/camera.aspect)*zoom, az+0.35+sway, 0.1+tilt);
  } else if (view === "screen"){
    orbit(new THREE.Vector3(screenAt.x + 1, 8.5, screenAt.z), Math.max(46, 52/camera.aspect)*zoom, az-0.22+sway*0.6, 0.08+tilt);
  } else if (view === "radio"){
    orbit(truck.position.clone().add(new THREE.Vector3(0.5, 3.2, 0)), Math.max(17, 17/camera.aspect)*zoom, az+0.45+sway, 0.24+tilt);
  } else if (CASE.camera && CASE.camera(view, e, sway)){
    // vue gérée par le module du cas
  } else if (view === "top"){
    orbit(new THREE.Vector3(0, 0, 8), Math.max(125, 150/camera.aspect)*zoom, az+sway*0.3, clamp(1.0+tilt, 0.2, 1.45));
  } else {
    const centre = new THREE.Vector3(0, -1.7, -10);
    const out = drone.position.clone().sub(centre).setY(0).normalize().applyAxisAngle(UP, az);
    const far = Math.max(1, 1.2/camera.aspect)*zoom;
    goalPos.copy(drone.position).addScaledVector(out, 3*far);
    goalPos.y += (12 + tilt*5)*far;
    goalLook.copy(centre);
  }
  goalPos.y = Math.max(goalPos.y, -1.3);
  const dt = Math.min(0.5, t - last);
  last = t;
  const speed = first ? 1 : 1 - Math.exp(-dt * (pointers.size ? 20 : 2.5));
  camera.position.lerp(goalPos, speed);
  look.lerp(goalLook, speed);
  camera.lookAt(look);
  first = false;
}

// l'exportateur n'est chargé qu'au clic : la page fonctionne sans internet
save.onclick = () => {
  const run = () => new THREE.GLTFExporter().parse([truck, truck2, jammer, drone, ...(CASE.models || [])], data => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], {type:"model/gltf-binary"}));
    a.download = CASE.file + ".glb";
    a.click();
  }, {binary:true, onlyVisible:false});
  if (THREE.GLTFExporter) return run();
  const s = document.createElement("script");
  s.src = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/exporters/GLTFExporter.js";
  s.onload = run;
  s.onerror = () => { save.textContent = "GLB : internet requis"; };
  document.head.append(s);
};

function resize(){
  camera.aspect = innerWidth/innerHeight;
  // décale la vue vers la gauche pour laisser la place à la carte
  camera.setViewOffset(innerWidth, innerHeight, innerWidth*(innerWidth > 700 ? 0.07 : 0.02), 0, innerWidth, innerHeight);
  renderer.setSize(innerWidth, innerHeight);
  // textes plus petits sur un écran étroit
  const f = Math.min(1, camera.aspect/1.1);
  labels.forEach(o => o.sp.scale.set(o.w*f, o.h*f, 1));
}
addEventListener("resize", resize);
resize();

// ===== Carte : la même scène vue de dessus =====
const mapCanvas = document.getElementById("map"), mg = mapCanvas.getContext("2d");
function drawMap(t){
  const size = mapCanvas.clientWidth, dpr = Math.min(devicePixelRatio, 2);
  if (mapCanvas.width !== Math.round(size*dpr)) mapCanvas.width = mapCanvas.height = Math.round(size*dpr);
  mg.setTransform(dpr, 0, 0, dpr, 0, 0);
  mg.clearRect(0, 0, size, size);
  const cur = SCENES[current];
  const k = size/(drone.visible ? 170 : 115);      // unités de côté
  const X = p => size/2 + p.x*k, Y = p => size/2 + p.z*k;
  const circle = (p, r, color, fill, alpha=1) => {
    mg.globalAlpha = alpha; mg.beginPath(); mg.arc(X(p), Y(p), Math.max(0, r), 0, Math.PI*2);
    if (fill){ mg.fillStyle = color; mg.fill(); } else { mg.strokeStyle = color; mg.lineWidth = 1; mg.stroke(); }
    mg.globalAlpha = 1;
  };
  const line = (a, b, color, alpha=0.6, dash=[]) => {
    mg.globalAlpha = alpha; mg.strokeStyle = color; mg.lineWidth = 1; mg.setLineDash(dash);
    mg.beginPath(); mg.moveTo(X(a), Y(a)); mg.lineTo(X(b), Y(b)); mg.stroke();
    mg.setLineDash([]); mg.globalAlpha = 1;
  };
  const flow = (a, b, color, speed, n=5) => {
    line(a, b, color);
    for (let i=0; i<n; i++) circle(new THREE.Vector3().lerpVectors(a, b, (i/n + t*speed) % 1), 1.8, color, true);
  };
  const text = (str, p, color, dy) => {
    mg.fillStyle = color; mg.font = "bold 9px system-ui, sans-serif"; mg.textAlign = "center";
    mg.fillText(str, X(p), Y(p)+dy);
  };
  // icône orientée comme l'objet 3D (avant vers -x)
  const vehicle = (o, color, w=12, h=6) => {
    mg.save(); mg.translate(X(o.position), Y(o.position)); mg.rotate(-o.rotation.y);
    mg.fillStyle = color; mg.fillRect(-w/2, -h/2, w, h);
    mg.fillStyle = "#fff"; mg.fillRect(-w/2, -h/2, 3, h);
    mg.restore();
  };

  mg.globalAlpha = 0.18; mg.strokeStyle = "#35dcff";
  for (let v=-75; v<=75; v+=25){
    mg.beginPath(); mg.moveTo(size/2+v*k, 0); mg.lineTo(size/2+v*k, size);
    mg.moveTo(0, size/2+v*k); mg.lineTo(size, size/2+v*k); mg.stroke();
  }
  mg.globalAlpha = 1;

  if (jammer.visible) for (let i=0; i<3; i++){
    const q = (t*0.22 + i/3) % 1;
    circle(jammer.position, (2 + q*24)*k, "#ff4655", false, (1-q)*state.power);
  }
  if (state.nulling) state.patterns.forEach(o => {
    mg.beginPath();
    o.pts.forEach((p, i) => { const x = size/2 + (o.me.x+p.x)*k, y = size/2 + (o.me.z+p.z)*k; i ? mg.lineTo(x, y) : mg.moveTo(x, y); });
    mg.globalAlpha = 0.2; mg.fillStyle = "#7dffcf"; mg.fill();
    mg.globalAlpha = 1; mg.strokeStyle = "#7dffcf"; mg.lineWidth = 1; mg.stroke();
    flow(jammer.position, o.stop, "#ff5563", 0.2, 4);
  });

  const at = q => new THREE.Vector3().lerpVectors(truck.position, truck2.position, q);
  if (!state.detail){
    if (state.low) flow(truck.position, truck2.position, "#ffc766", 0.06, 4);
    else if (state.hit){
      flow(truck.position, at(0.34), "#bff6ff", 0.3, 3);
      line(at(0.34), at(0.55), "#ff4655", 0.8, [3,3]);
      line(at(0.66), truck2.position, "#6b7c88", 0.4);
      text("✕", at(0.58), "#ff4655", 3);
    } else if (state.send) flow(truck.position, truck2.position, "#bff6ff", state.spread ? 0.06 : 0.12, 7);
    if (!drone.visible) text(state.low ? "BANDE BASSE" : !state.send ? "SILENCE" : state.spread ? "SIGNAL ÉTALÉ" : "CANAL " + (state.ch+1), at(0.5), state.hit ? "#ff8a94" : "#c4f4ff", cur.axis ? -28 : -10);
  }
  if (order.visible) circle(order.position, 3, "#ffc766", true);
  if (cur.relay){
    flow(truck.position, drone.position, "#7dffcf", 0.2);
    flow(drone.position, truck2.position, "#7dffcf", 0.2);
  }

  vehicle(truck, "#35dcff"); text("C1", truck.position, "#c4f4ff", 15);
  vehicle(truck2, "#35dcff"); text("C2", truck2.position, "#c4f4ff", 15);
  if (jammer.visible){ vehicle(jammer, "#ff4655"); text("BROUILLEUR", jammer.position, "#ff8a94", 17); }

  if (drone.visible){
    circle(new THREE.Vector3(), 70*k, "#9dffd9", false, 0.25);
    mg.save(); mg.translate(X(drone.position), Y(drone.position)); mg.rotate(-drone.rotation.y);
    mg.strokeStyle = "#9dffd9"; mg.lineWidth = 2.5; mg.beginPath();
    mg.moveTo(-8,0); mg.lineTo(7,0); mg.moveTo(-1,-10); mg.lineTo(-1,10); mg.moveTo(6,-4); mg.lineTo(6,4); mg.stroke();
    mg.restore();
    text("DRONE", drone.position, "#9dffd9", -13);
  }
  if (CASE.map) CASE.map({X, Y, k, circle, line, flow, text, mg, vehicle}, t);
  mg.fillStyle = "#7fe9ff"; mg.font = "bold 10px system-ui, sans-serif"; mg.textAlign = "left";
  mg.fillText("VUE DE DESSUS", 7, 14);
}

// ===== État du moment =====
const state = {};
function updateState(e){
  const c = SCENES[current], b = bandAt(c, e);
  state.ch = c.plan(c.hop(e));
  state.screen = !!c.screen && !(c.then && e > c.then[0]);
  state.nulling = c.nullAt !== undefined && e >= c.nullAt;
  state.patterns = c.axis ? patternAxis : patternSide;
  state.band = state.nulling ? null : b;
  state.power = b ? 1 : 0.25;
  state.low = !!c.low;
  state.spread = c.spreadAt !== undefined && e >= c.spreadAt;
  state.send = !c.send || c.send(e);
  // signal perdu : canal touché, ou creux qui vise aussi le partenaire
  state.detail = !!(c.locate || c.measure || c.patriot);
  state.hit = !state.detail && state.send && !state.spread && !state.low && (levelAt(state.band, state.ch) > 0 || (state.nulling && !!c.axis));
  state.retired = c.retireAt !== undefined && e >= c.retireAt ? 4 : -1;
  const text = c.lines[Math.min((c.at || []).filter(x => e >= x).length, c.lines.length-1)] || "";
  if (desc.textContent !== text) desc.textContent = text;
}

function updateLink(t, e){
  const c = SCENES[current], b = state.band, on3d = !state.screen, wide = b && b.hi > b.lo, detail = state.detail;
  const readable = on3d && !state.nulling && !c.relay && !detail && camera.position.distanceTo(tipA.clone().lerp(tipB, 0.5)) < 140;
  const jamOn = !!b && on3d && !detail, main = on3d && !state.low && !c.relay && !detail;
  lanes.forEach((l, i) => {
    const lv = levelAt(b, i), gone = i === state.retired;
    l.wire.visible = on3d && !detail;
    l.wire.material.color.set(lv && !state.spread ? 0xff4655 : 0x35dcff);
    l.wire.material.opacity = lv ? 0.9 : 0.3;
    l.live.visible = main && state.send && (state.spread || i === state.ch);
    l.live.material.opacity = 0.55;
    l.live.material.color.set(state.hit ? 0xff8a94 : state.spread ? 0x35dcff : 0xbff6ff);
    l.jam.visible = !!(jamOn && wide && lv > 0);
    l.jam.material.opacity = 0.2*lv + Math.sin(t*9 + i)*0.03;
    l.tag.visible = readable;
    l.tag.userData.write(gone ? (i+1) + "  retiré" : String(i+1), lv ? "#ff6b78" : main && i === state.ch ? "#ffffff" : "#4fb6d0");
  });
  axis.visible = readable;
  jamTube.visible = jamOn && !wide;
  if (jamTube.visible){
    jamTube.position.y = b.lo*STEP;
    jamTube.material.opacity = (state.retired === b.lo ? 0.16 : 0.3) + Math.sin(t*9)*0.05;
  }

  // paquets : sur le canal du moment, sur tous les canaux (étalé) ou sur la bande basse
  const slot = Math.floor(e/2) % 2;
  data.forEach((d, i) => {
    const speed = state.low || state.spread ? 0.07 : 0.2;
    const k = (d.userData.offset + t*speed) % 1, lostDot = state.hit && k > 0.34;
    if (state.low) onLow(slot, k, d.position); else onLane(state.spread ? i%N : state.ch, k, d.position);
    d.material.color.set(lostDot ? 0xff4655 : state.low ? 0xffc766 : 0xbff6ff);
    if (lostDot){
      d.position.y += (Math.random()-0.5)*(k-0.34)*12;
      d.position.z += (Math.random()-0.5)*(k-0.34)*12;
    }
    d.visible = on3d && !c.relay && !detail && state.send && (!state.low || i%4 === 0) && (!lostDot || (k < 0.55 && Math.random() > 0.4));
    d.scale.setScalar(d.userData.size * (state.low ? 2.6 : 1) * Math.max(1, d.position.distanceTo(camera.position)/45));
  });
  lows.forEach((l, i) => { l.wire.visible = state.low; l.live.visible = state.low && i === slot; });
  lowTag.visible = state.low;

  beam.visible = probe.group.visible = jamOn && !wide;
  fan.visible = !!(jamOn && wide);
  cross.visible = state.hit && on3d && !state.low;
  onLane(c.relay ? 4.5 : state.ch, 0.58, cross.position);
  if (beam.visible){
    onLane(b.lo, 0.5, aim);
    const dir = aim.clone().sub(tipJ), len = dir.length();
    beam.position.copy(tipJ).addScaledVector(dir, 0.5);
    beam.quaternion.setFromUnitVectors(UP, dir.normalize());
    beam.scale.set(1.1, len, 1.1);
  }
  if (fan.visible){
    const p = fanGeo.attributes.position;
    [tipJ, onLane(b.lo, 0.2), onLane(b.lo, 0.8), onLane(b.hi, 0.8), onLane(b.hi, 0.2)].forEach((v, i) => p.setXYZ(i, v.x, v.y, v.z));
    p.needsUpdate = true;
    fan.material.opacity = 0.09*b.power;
  }
  noise.forEach((d, i) => {
    d.visible = !!(jamOn && (wide || i < 60));
    if (!d.visible) return;
    onLane(b.lo + Math.random()*(b.hi-b.lo), 0.2 + Math.random()*0.6, d.position);
    d.position.y += (Math.random()-0.5)*1.6; d.position.z += (Math.random()-0.5)*1.6;
    d.scale.setScalar(0.05 * Math.max(1, d.position.distanceTo(camera.position)/45));
  });

  // canal courant puis canaux suivants, identiques sur les deux camions
  const list = [0,1,2].map(j => c.plan(c.hop(e)+j)+1);
  strips.forEach(s => {
    s.visible = main && !state.nulling;
    s.position.copy(s.userData.tip).y += clamp(camera.position.distanceTo(s.userData.tip)*0.032, 0.9, 5);
    s.userData.write(!state.send ? "SILENCE" : state.spread ? "SIGNAL ÉTALÉ" : "CANAL " + list.join(" › "), state.hit ? "#ff6b78" : state.send ? "#c4f4ff" : "#ffd08a");
  });

  const T = c.commit && c.commit.T;
  control.group.visible = !!T;
  const go = clamp((e - 0.8)/2.2, 0, 1), back = clamp((e - 3.6)/2.2, 0, 1);
  order.visible = orderTag.visible = !!T && (go > 0 && go < 1 || back > 0 && back < 1 || e > 6.2 && e < T + 2.5);
  if (order.visible){
    order.position.lerpVectors(whipA, whipB, e > 6.2 ? 0.5 : back > 0 ? 1 - back : go);
    orderTag.position.copy(order.position).y += 2.4;
    orderTag.userData.write(e > T ? c.commit.name + " ACTIF" : e > 6.2 ? "T − " + Math.ceil(T - e) : back > 0 ? "CONFIRMÉ ✓" : c.commit.name + ", INSTANT T", "#ffd08a");
  }

  holo.visible = rays.visible = state.screen;
  verdict.visible = state.screen && !!c.verdict && e > 6;
  if (c.verdict) verdict.userData.write(c.verdict, c.verdictColor || "#ff6b78");
  if (state.screen) drawScreen(e, c);

  [patternSide, patternAxis].forEach(set => set.forEach(o => {
    o.group.visible = o.ray.group.visible = o.end.visible = state.nulling && set === state.patterns;
    if (!o.group.visible) return;
    o.group.scale.setScalar(smooth(clamp((e - c.nullAt)/1.2, 0.01, 1)));
    o.ray.update(t, 0.12);
  }));
  probe.update(t, 0.25);
}

// ===== Démarrage : appelé par chaque cas avec ses animations =====
function startCase(config){
  CASE = config;
  const usable = SLIDES.filter(s => config.scenes[s.id] || console.warn("Diapositive inconnue :", s.id));
  const shown = usable.filter(s => s.show);
  SCENES = (shown.length ? shown : usable).map(s => ({hop:e => Math.floor(e), plan:i => planBase[i], ...config.scenes[s.id], ...s}));
  SCENES.forEach((c, i) => {
    const b = document.createElement("button");
    b.textContent = i+1; b.title = c.title; b.dataset.scene = i;
    b.onclick = () => setScene(i);
    scenes.insertBefore(b, next);
  });
  if (SCENES.some(c => c.relay)){
    const b = document.createElement("button");
    b.textContent = "Vue du drone"; b.dataset.view = "drone";
    b.onclick = () => { switched = true; setView("drone"); };
    views.insertBefore(b, views.children[2]);
  }
  setScene(0);
  const clock = new THREE.Clock();
  (function animate(){
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime(), e = performance.now()/1000 - sceneStart;
    if (drone.visible){
      droneAngle += Math.min(0.1, t - droneClock)*1.02*0.09;
      const a = droneAngle, R = 70;
      drone.position.set(Math.cos(a)*R, 148.3 + Math.sin(t*1.3)*0.12, Math.sin(a)*R);
      drone.rotation.set(-0.3, Math.PI/2 - a, 0);
      droneTip.copy(drone.position).y -= 0.35;
      prop.rotation.x = t*25;
      up.update(t, 0.07); down.update(t, 0.07);
    }
    droneClock = t;
    updateState(e);
    updateCamera(t, e);
    if (CASE.frame) CASE.frame(SCENES[current], t, e);
    updateLink(t, e);
    marker.position.copy(drone.position);
    marker.visible = drone.visible && drone.position.distanceTo(camera.position) > 60;
    waves.forEach((w, i) => {
      const q = (t*0.22 + i/waves.length) % 1;
      w.scale.setScalar(2 + q*24);
      w.material.opacity = (1-q)*0.3*state.power;
    });
    const k = (t*0.4)%1;
    truckScans.forEach(c => { c.scale.setScalar(1 + k*5); c.material.opacity = 1-k; });
    if (!gauge.hidden){
      dbm.textContent = CASE.gauge(state, Math.sin(t*1.7)*4 + Math.sin(t*5.3)*1.5);
      [...bars.children].forEach((b, i) => {
        const hop = state.send && i === state.ch, lv = levelAt(state.band, i);
        b.style.height = (lv ? 92*lv + Math.sin(t*8 + i)*8 : hop ? 48 : 10 + 4*Math.sin(t*6 + i*2)) + "%";
        b.style.background = lv ? "#ff4655" : hop ? "#bff6ff" : "#27708c";
      });
    }
    renderer.render(scene, camera);
    drawMap(t);
  })();
}
