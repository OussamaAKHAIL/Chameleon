/* Diapos du CNN (Anass KRIM) : même construction que les diapos SVM de graphes.js.
   Chiffres : entraînement complet du notebook cnn/cnn_jamming_classifier_v2.ipynb
   (results/cnn_history.csv, results/preds_cnn_val.csv), recopiés dans data/cnn_donnees.js. */
(() => {
  const D = window.CNN || {};
  const H = (window.DIAPOS = window.DIAPOS || {});
  const CLS = ["none", "spot", "sweep", "pulse", "barrage"];
  const COUL = { none: "#8e9bb0", spot: "#e07f86", sweep: "#d8b56f", pulse: "#a397e6", barrage: "#6fc4d8" };
  const VIO = "#9289d6", VIO2 = "#a397e6", CYAN = "#86d6e8";
  const NS = "http://www.w3.org/2000/svg";
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const fr = (v, d = 1) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent?.appendChild(e); return e; };
  const svgG = (box, w, h) => { const s = el("svg", { viewBox: `0 0 ${w} ${h}`, class: "graph", width: w, height: h }); s.style.width = "100%"; s.style.height = "auto"; box.appendChild(s); return s; };
  const bulle = box => { let b = box.querySelector(".bulle"); if (!b) { b = document.createElement("div"); b.className = "bulle"; box.appendChild(b); } return b; };
  const montreBulle = (b, html, x, y) => { b.innerHTML = html; b.style.left = x + "px"; b.style.top = y + "px"; b.style.opacity = 1; };
  const compte = diapo => $$("[data-compte]", diapo).forEach(s => {
    const fin = +s.dataset.compte, dec = +s.dataset.dec || 0, t0 = performance.now() + 350;
    const tick = t => { const p = Math.max(0, Math.min(1, (t - t0) / 1400)), e = 1 - (1 - p) ** 3;
      s.textContent = fr(fin * e, dec); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const puces = (box, items, on, f) => {
    box.innerHTML = items.map(([k, t, c]) => `<button class="puce${k === on ? " on" : ""}" data-v="${k}"${c ? ` data-k style="--k:${c}"` : ""}>${t}</button>`).join("");
    $$(".puce", box).forEach(b => b.onclick = () => { $$(".puce", box).forEach(x => x.classList.toggle("on", x === b)); f(b.dataset.v); });
  };

  /* ───── spectrogrammes réels (uint8, 128 fréquences × 256 instants, haut = fréquences hautes) ───── */
  const lut = stops => { const c = stops.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
    return Array.from({ length: 256 }, (_, v) => { const x = v / 255 * (c.length - 1), i = Math.min(c.length - 2, Math.floor(x)), f = x - i;
      return c[i].map((a, k) => Math.round(a + (c[i + 1][k] - a) * f)); }); };
  const LUT_S = lut(["#040812", "#0d2340", "#1f5a7a", "#57b8cf", "#bfefff", "#ffffff"]);
  const LUT_V = lut(["#05060f", "#1c1840", "#4a4290", "#9289d6", "#e2ddff", "#ffffff"]);
  const SPEC = {};
  const spec = c => SPEC[c] ??= Uint8Array.from(atob(D.specs[c]), ch => ch.charCodeAt(0));
  const tampon = document.createElement("canvas"); tampon.width = 256; tampon.height = 128;
  function dessine(cv, val, L = LUT_S) {          // val(r, k) -> 0..255
    const t = tampon.getContext("2d"), im = t.createImageData(256, 128);
    for (let r = 0; r < 128; r++) for (let k = 0; k < 256; k++) {
      const v = Math.max(0, Math.min(255, val(r, k) | 0)), o = (r * 256 + k) * 4, c = L[v];
      im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255; }
    t.putImageData(im, 0, 0);
    const ctx = cv.getContext("2d"); ctx.imageSmoothingEnabled = false; ctx.drawImage(tampon, 0, 0, cv.width, cv.height);
    return ctx;
  }

  /* graphique en lignes (même rendu que graphes.js), avec zone grisée optionnelle */
  function lignes(box, o) {
    const W = o.w ?? 640, Hh = o.h ?? 300, m = { l: 54, r: 16, t: 14, b: o.legende ? 60 : 38 };
    box.innerHTML = ""; const s = svgG(box, W, Hh), b = bulle(box);
    const x0 = Math.min(...o.x), x1 = Math.max(...o.x);
    const px = v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r);
    const py = v => Hh - m.b - (v - o.ymin) / (o.ymax - o.ymin) * (Hh - m.t - m.b);
    if (o.zone) { el("rect", { x: px(o.zone[0]), width: px(o.zone[1]) - px(o.zone[0]), y: m.t, height: Hh - m.b - m.t, fill: "rgba(146,137,214,.08)" }, s);
      el("text", { x: (px(o.zone[0]) + px(o.zone[1])) / 2, y: m.t + 16, "text-anchor": "middle", fill: VIO }, s).textContent = o.zoneTxt || ""; }
    for (const t of o.yticks) { el("line", { x1: m.l, x2: W - m.r, y1: py(t), y2: py(t), class: "grillage" }, s);
      el("text", { x: m.l - 8, y: py(t) + 4, "text-anchor": "end" }, s).textContent = o.yfmt ? o.yfmt(t) : t; }
    for (const t of o.xticks) el("text", { x: px(t), y: Hh - m.b + 20, "text-anchor": "middle" }, s).textContent = t;
    el("line", { x1: m.l, x2: W - m.r, y1: Hh - m.b, y2: Hh - m.b, class: "axe" }, s);
    if (o.xlabel) el("text", { x: W - m.r, y: Hh - m.b + 38, "text-anchor": "end" }, s).textContent = o.xlabel;
    o.series.forEach(se => {
      const d = o.x.map((x, k) => `${k ? "L" : "M"}${px(x).toFixed(1)},${py(Math.max(o.ymin, Math.min(o.ymax, se.y[k]))).toFixed(1)}`).join("");
      const p = el("path", { d, fill: "none", stroke: se.c, "stroke-width": 2.4 }, s);
      const L = p.getTotalLength?.() || 1000; p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
      p.style.transition = "stroke-dashoffset 1.6s cubic-bezier(.3,.7,.2,1)"; requestAnimationFrame(() => requestAnimationFrame(() => p.style.strokeDashoffset = 0));
      o.x.forEach((x, k) => el("circle", { cx: px(x), cy: py(Math.max(o.ymin, Math.min(o.ymax, se.y[k]))), r: 3, fill: se.c }, s));
    });
    if (o.marque) { el("line", { x1: px(o.marque), x2: px(o.marque), y1: m.t, y2: Hh - m.b, stroke: "rgba(255,255,255,.35)", "stroke-dasharray": "3 4" }, s);
      const se = o.series[o.serieMarque ?? 1]; el("circle", { cx: px(o.marque), cy: py(se.y[o.x.indexOf(o.marque)]), r: 7, fill: "none", stroke: "#fff", "stroke-width": 1.5 }, s); }
    const guide = el("line", { y1: m.t, y2: Hh - m.b, stroke: "rgba(146,137,214,.4)", opacity: 0 }, s);
    s.addEventListener("mousemove", e => {
      const r = s.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * W;
      let k = 0; o.x.forEach((x, j) => { if (Math.abs(px(x) - mx) < Math.abs(px(o.x[k]) - mx)) k = j; });
      guide.setAttribute("x1", px(o.x[k])); guide.setAttribute("x2", px(o.x[k])); guide.setAttribute("opacity", 1);
      const sc = r.width / W / (window.ECHELLE || 1);
      montreBulle(b, `<span class="d">${o.xnom}</span> ${o.x[k]}<br>` + o.series.map(se =>
        `<span style="color:${se.c}">●</span> ${se.nom} : ${o.yfmt ? o.yfmt(se.y[k]) : se.y[k]}`).join("<br>"), px(o.x[k]) * sc + 14, m.t * sc);
    });
    s.addEventListener("mouseleave", () => { guide.setAttribute("opacity", 0); b.style.opacity = 0; });
    if (o.legende) o.series.forEach((se, k) => {
      el("rect", { x: m.l + k * 180, y: Hh - 9, width: 14, height: 3, fill: se.c }, s);
      el("text", { x: m.l + 20 + k * 180, y: Hh - 4 }, s).textContent = se.nom;
    });
  }

  /* ───────── 6. CNN : spectrogramme → piles de cartes → 5 probabilités ───────── */
  H.cnn = {
    init() {
      FORMES.blob($("#blob-cnn"), { id: "bc", c1: "#c3bdf5", c2: "#221d55", alpha: .5 });
      const s = $("#cnn-pile");
      const etages = [[16, 150, 6], [32, 110, 7], [64, 78, 8], [128, 54, 9]];   // filtres, hauteur, nb de feuilles dessinées
      let x = 18;
      etages.forEach(([n, h, f], e) => {
        const g = el("g", { class: "etage", style: `opacity:0;transition:opacity .6s ${.4 + e * .35}s` }, s);
        for (let k = f - 1; k >= 0; k--) el("rect", { x: x + k * 5, y: 150 - h / 2 - k * 4, width: h * .55, height: h, rx: 3,
          fill: `rgba(146,137,214,${.08 + (1 - k / f) * .16})`, stroke: `rgba(195,189,245,${.25 + (1 - k / f) * .4})`, "stroke-width": 1 }, g);
        el("text", { x: x + h * .27 + f * 2.5, y: 150 + h / 2 + 30, "text-anchor": "middle", fill: "#c3bdf5", "font-size": 14 }, g).textContent = n;
        x += h * .55 + f * 5 + 16;
      });
      el("text", { x: 210, y: 288, "text-anchor": "middle", fill: "var(--pale)", "font-size": 12 }, s).textContent = "nombre de filtres par bloc";
      const p = { none: .000, spot: .000, sweep: 1.00, pulse: .000, barrage: .000 };
      $("#cnn-sortie5").innerHTML = CLS.map(c => `<div style="display:grid;grid-template-columns:80px 1fr 50px;gap:10px;align-items:center;font-size:17px">
        <span style="color:${COUL[c]}">${c}</span><span style="height:8px;background:rgba(255,255,255,.05);border-radius:4px;overflow:hidden">
        <i style="display:block;height:100%;width:0;background:${COUL[c]};transition:width 1s 1.9s" data-w="${Math.max(2, p[c] * 100)}"></i></span>
        <span class="mono" style="font-size:14px;color:${c === "sweep" ? "var(--encre)" : "var(--pale)"}">${fr(p[c], 2)}</span></div>`).join("");
    },
    entree() {
      $$("#cnn-pile .etage").forEach(g => g.style.opacity = 0); $$("#cnn-sortie5 i").forEach(i => i.style.width = 0);
      setTimeout(() => { $$("#cnn-pile .etage").forEach(g => g.style.opacity = 1); $$("#cnn-sortie5 i").forEach(i => i.style.width = i.dataset.w + "%"); }, 60);
    },
  };

  /* ───────── 6b. architecture ───────── */
  const ARCHI = [
    { nom: "Entrée", forme: [1, 128, 256], p: 0, t: "Le spectrogramme normalisé : <b>1 couche</b> de 128 × 256 pixels." },
    { nom: "Bloc 1", forme: [16, 64, 128], p: 176, t: "<b>16 filtres</b> cherchent des détails simples : points brillants, bords. L'image passe à 64 × 128." },
    { nom: "Bloc 2", forme: [32, 32, 64], p: 4672, t: "<b>32 filtres</b> combinent ces détails en morceaux de lignes." },
    { nom: "Bloc 3", forme: [64, 16, 32], p: 18560, t: "<b>64 filtres</b> reconnaissent des formes plus grandes : diagonales, salves." },
    { nom: "Bloc 4", forme: [128, 8, 16], p: 73984, t: "<b>128 filtres</b> : des motifs complets. C'est là que sont les trois quarts des paramètres." },
    { nom: "Moyenne globale", forme: [128], p: 0, t: "Chaque carte devient <b>un seul nombre</b> : « ce motif est-il présent quelque part ? »" },
    { nom: "Dropout + linéaire", forme: [5], p: 645, t: "Dropout 0,3 éteint des neurones au hasard pendant l'entraînement. La couche finale donne <b>5 scores</b>, puis softmax → 5 probabilités." },
  ];
  H["cnn-archi"] = { init() {
    const liste = $("#archi-liste"), s = $("#archi-svg");
    liste.innerHTML = ARCHI.map((a, k) => `<div class="archi-l" data-k="${k}" style="display:grid;grid-template-columns:190px 1fr 90px;gap:10px;align-items:center;padding:7px 10px;border-radius:8px;cursor:pointer;font-size:17px">
      <span>${a.nom}</span><span class="mono" style="font-size:14px;color:var(--doux)">${a.forme.join(" × ")}</span>
      <span class="mono" style="font-size:14px;text-align:right">${a.p ? fr(a.p, 0) : "0"}</span></div>`).join("") +
      `<div style="display:grid;grid-template-columns:190px 1fr 90px;gap:10px;padding:9px 10px 0;border-top:1px solid var(--bord);margin-top:6px;font-size:17px">
      <b class="v">Total</b><span class="petit">paramètres appris</span><b class="mono v" style="text-align:right">98 037</b></div>`;
    const hauteur = { 128: 240, 64: 170, 32: 120, 16: 84, 8: 56 };
    const groupes = []; let x = 40;
    ARCHI.forEach((a, k) => {
      const g = el("g", { style: "cursor:pointer;transition:opacity .3s" }, s); groupes.push(g);
      if (a.forme.length === 3) {
        const [c, hh, ww] = a.forme, h = hauteur[hh], w = 8 + Math.log2(c + 1) * 8, dx = 12 + ww / 256 * 50, dy = 8 + ww / 256 * 34;
        const y = 175 - h / 2 + dy / 2;
        el("path", { d: `M${x},${y} L${x + dx},${y - dy} L${x + w + dx},${y - dy} L${x + w},${y} Z`, fill: "rgba(195,189,245,.16)", stroke: "rgba(195,189,245,.5)" }, g);
        el("path", { d: `M${x + w},${y} L${x + w + dx},${y - dy} L${x + w + dx},${y + h - dy} L${x + w},${y + h} Z`, fill: "rgba(74,66,144,.35)", stroke: "rgba(195,189,245,.5)" }, g);
        el("rect", { x, y, width: w, height: h, fill: "rgba(146,137,214,.32)", stroke: "#c3bdf5", "stroke-width": 1.2, class: "face" }, g);
        el("text", { x: x + w / 2 + dx / 2, y: y - dy - 10, "text-anchor": "middle", "font-size": 12, fill: "var(--pale)" }, g).textContent = "temps";
        el("text", { x: x + w / 2, y: 330, "text-anchor": "middle", "font-size": 14, fill: "var(--doux)" }, g).textContent = c === 1 ? "image" : `${c} cartes`;
        el("text", { x: x + w / 2, y: 350, "text-anchor": "middle", "font-size": 12, fill: "var(--pale)" }, g).textContent = `${hh}×${ww}`;
        x += w + dx + 30;
      } else {
        const n = a.forme[0], h = n === 128 ? 200 : 90, w = 14, y = 170 - h / 2;
        if (n === 128) el("rect", { x, y, width: w, height: h, rx: 3, fill: "rgba(134,214,232,.18)", stroke: CYAN, class: "face" }, g);
        else CLS.forEach((c, j) => el("circle", { cx: x + 7, cy: y + j * 22 + 4, r: 8, fill: COUL[c], opacity: .85, class: j ? "" : "face" }, g));
        el("text", { x: x + 7, y: 330, "text-anchor": "middle", "font-size": 14, fill: "var(--doux)" }, g).textContent = n === 128 ? "128" : "5";
        x += w + 70;
      }
    });
    const choisir = k => {
      $$(".archi-l", liste).forEach((l, j) => { l.style.background = j === k ? "rgba(146,137,214,.16)" : ""; l.style.color = j === k ? "var(--encre)" : ""; });
      groupes.forEach((g, j) => g.style.opacity = j === k ? 1 : .35);
      $("#archi-txt").innerHTML = ARCHI[k].t;
    };
    $$(".archi-l", liste).forEach(l => l.onclick = () => choisir(+l.dataset.k));
    groupes.forEach((g, k) => g.onclick = () => choisir(k));
    choisir(1);
  } };

  /* ───────── 6c. préparation : miroir en fréquence et décalage dans le temps ───────── */
  const PREP = {
    orig: "La trame telle que le générateur la donne.",
    flip: "<b>Miroir en fréquence</b> (f → −f) : le même brouilleur, de l'autre côté de la bande. Un balayage montant devient descendant, c'est toujours un sweep.",
    shift: "<b>Décalage circulaire</b> de quelques colonnes (ici 16, ≈ 51 µs) : le brouilleur peut commencer à tout moment. La ligne pointillée marque la coupure.",
  };
  H["cnn-prep"] = { init() {
    let a = "orig", c = "sweep", s = 16;
    const cv = $("#prep-cv");
    const trace = () => {
      const S = spec(c);
      const ctx = dessine(cv, (r, k) => {
        const rr = a === "flip" ? (126 - r + 128) % 128 : r, kk = a === "shift" ? (k - s + 256) % 256 : k;
        return S[rr * 256 + kk]; });
      if (a === "shift") { const xs = s / 256 * cv.width; ctx.strokeStyle = "rgba(195,189,245,.9)"; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(xs, 0); ctx.lineTo(xs, cv.height); ctx.stroke(); ctx.setLineDash([]); }
      $("#prep-txt").innerHTML = PREP[a];
    };
    $$("#prep-aug .puce").forEach(b => b.onclick = () => { $$("#prep-aug .puce").forEach(x => x.classList.toggle("on", x === b));
      if (b.dataset.a === "shift" && a === "shift") s = s === 16 ? -16 : 16; a = b.dataset.a; trace(); });
    puces($("#prep-cls"), ["spot", "sweep", "pulse"].map(k => [k, k, COUL[k]]), c, v => { c = v; trace(); });
    trace();
  } };

  /* ───────── 6d. convolution : un vrai filtre 3×3 appliqué à un vrai spectrogramme ───────── */
  const FILTRES = {
    h: { nom: "ligne horizontale", k: [-1, -1, -1, 2, 2, 2, -1, -1, -1], t: "Réagit aux <b>raies horizontales</b> : notre signal et le <b>spot</b> s'allument." },
    v: { nom: "ligne verticale", k: [-1, 2, -1, -1, 2, -1, -1, 2, -1], t: "Réagit aux <b>bords verticaux</b> : le début et la fin de chaque salve du <b>pulse</b>." },
    d: { nom: "diagonale", k: [-1, -1, 2, -1, 2, -1, 2, -1, -1], t: "Réagit aux <b>diagonales montantes</b> : les dents de scie du <b>sweep</b>." },
    l: { nom: "contour", k: [-1, -1, -1, -1, 8, -1, -1, -1, -1], t: "Réagit à <b>tout changement brusque</b> : utile pour trouver les bords d'un <b>barrage</b>." },
  };
  H["cnn-conv"] = { init() {
    let f = "d", c = "sweep", sortie = null, t0 = performance.now();
    const cin = $("#conv-in"), cout = $("#conv-out");
    const calcule = () => {
      const S = spec(c), K = FILTRES[f].k, Y = new Float32Array(128 * 256);
      for (let r = 0; r < 128; r++) for (let k = 0; k < 256; k++) {
        let y = 0, j = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++, j++) {
          const rr = Math.min(127, Math.max(0, r + a)), kk = Math.min(255, Math.max(0, k + b)); y += K[j] * S[rr * 256 + kk]; }
        Y[r * 256 + k] = Math.max(0, y);                      // ReLU
      }
      const tri = Float32Array.from(Y).sort(), hi = tri[Math.floor(tri.length * .995)] || 1;
      sortie = Y.map(v => v / hi * 255);
      dessine(cin, (r, k) => S[r * 256 + k]);
      $("#conv-noyau").innerHTML = K.map(v => `<div class="mono" style="height:52px;display:grid;place-items:center;border-radius:8px;font-size:18px;
        background:${v > 0 ? `rgba(146,137,214,${.18 + v / 8 * .5})` : "rgba(255,255,255,.04)"};border:1px solid var(--bord)">${v}</div>`).join("");
      $("#conv-etat").innerHTML = `<div class="etiq" style="color:var(--violet)">Filtre « ${FILTRES[f].nom} » sur un ${c}</div><p style="font-size:18px">${FILTRES[f].t}</p>`;
      t0 = performance.now();
    };
    puces($("#conv-filtre"), Object.entries(FILTRES).map(([k, o]) => [k, o.nom]), f, v => { f = v; calcule(); });
    puces($("#conv-img"), CLS.slice(1).map(k => [k, k, COUL[k]]), c, v => { c = v; calcule(); });
    calcule();
    // la fenêtre balaie l'image ligne par ligne, la sortie se révèle derrière elle
    let fini = -1;
    FORMES.boucle(cout, () => {
      const p = Math.min(1, (performance.now() - t0) / 3800), ligne = Math.floor(p * 128);
      if (p >= 1 && fini === t0) return; if (p >= 1) fini = t0;
      dessine(cout, (r, k) => r < ligne ? sortie[r * 256 + k] : 0, LUT_V);
      const ci = cin.getContext("2d"); dessine(cin, (r, k) => spec(c)[r * 256 + k]);
      if (p < 1) { const sx = cin.width / 256, sy = cin.height / 128, k = Math.floor((performance.now() / 4) % 256);
        ci.strokeStyle = "#e2ddff"; ci.lineWidth = 2; ci.strokeRect((k - 4) * sx, (ligne - 4) * sy, 9 * sx, 9 * sy);
        ci.fillStyle = "rgba(146,137,214,.25)"; ci.fillRect(0, ligne * sy, cin.width, 1.5); }
    });
  } };

  /* ───────── 6e. réglage : la perte d'entropie croisée ───────── */
  H["cnn-reglage"] = { init() {
    const box = $("#ce-graph"), W = 580, Hh = 300, m = { l: 50, r: 14, t: 14, b: 40 }, s = svgG(box, W, Hh);
    const px = p => m.l + p * (W - m.l - m.r), py = v => Hh - m.b - v / 4 * (Hh - m.t - m.b);
    [0, 1, 2, 3, 4].forEach(t => { el("line", { x1: m.l, x2: W - m.r, y1: py(t), y2: py(t), class: "grillage" }, s);
      el("text", { x: m.l - 8, y: py(t) + 4, "text-anchor": "end" }, s).textContent = t; });
    [0, .25, .5, .75, 1].forEach(t => el("text", { x: px(t), y: Hh - m.b + 20, "text-anchor": "middle" }, s).textContent = fr(t, 2));
    el("text", { x: W - m.r, y: Hh - 4, "text-anchor": "end" }, s).textContent = "probabilité donnée à la bonne classe →";
    el("text", { x: m.l + 120, y: m.t + 40, fill: VIO2, "font-size": 16 }, s).textContent = "perte = −ln p";
    let d = ""; for (let p = .02; p <= 1.0001; p += .01) d += `${d ? "L" : "M"}${px(p).toFixed(1)},${py(-Math.log(p)).toFixed(1)}`;
    el("path", { d, fill: "none", stroke: VIO2, "stroke-width": 2.6 }, s);
    const guide = el("line", { stroke: "rgba(255,255,255,.3)", "stroke-dasharray": "3 4" }, s), pt = el("circle", { r: 8, fill: "#fff" }, s);
    const lab = el("text", { "font-size": 15, fill: "#fff" }, s);
    const maj = () => { const p = +$("#ce-p").value, L = -Math.log(p);
      guide.setAttribute("x1", px(p)); guide.setAttribute("x2", px(p)); guide.setAttribute("y1", py(L)); guide.setAttribute("y2", Hh - m.b);
      pt.setAttribute("cx", px(p)); pt.setAttribute("cy", py(L)); lab.setAttribute("x", px(p) + (p > .6 ? -40 : 16)); lab.setAttribute("y", py(L) - (p > .6 ? 22 : 4));
      lab.textContent = `perte ${fr(L, 2)}`; $("#ce-pv").textContent = fr(p, 2);
      $("#ce-txt").innerHTML = p >= .8 ? "<b class='v'>Sûr et juste</b> : la perte est presque nulle, les poids bougent à peine."
        : p >= .35 ? "<b class='v'>Hésitant</b> : perte moyenne, correction moyenne."
        : "<b class='rg'>Sûr de la mauvaise classe</b> : la perte explose, la correction est forte."; };
    $("#ce-p").oninput = maj; maj();
  } };

  /* ───────── 6f. courbes d'entraînement réelles ───────── */
  H["cnn-courbes"] = { entree() {
    const h = D.hist; if (!h) return;
    const base = { x: h.ep, xticks: [1, 5, 10, 15, 17, 20, 24], xnom: "époque", xlabel: "époque", legende: true, marque: 17, zone: [17, 24], zoneTxt: "7 époques sans record", w: 680, h: 330 };
    lignes($("#cc-perte"), { ...base, ymin: 0, ymax: .9, yticks: [0, .2, .4, .6, .8], yfmt: v => fr(v, v ? 2 : 0),
      series: [{ nom: "entraînement", y: h.tl, c: VIO2 }, { nom: "validation", y: h.vl, c: CYAN }] });
    lignes($("#cc-prec"), { ...base, ymin: .65, ymax: 1.005, yticks: [.7, .8, .9, 1], yfmt: v => fr(v * 100, 0) + " %",
      zoneTxt: "", series: [{ nom: "entraînement", y: h.ta, c: VIO2 }, { nom: "validation", y: h.va, c: CYAN }] });
  } };

  /* ───────── 6g. résultats : matrice de confusion (validation) ───────── */
  H["cnn-resultats"] = { init() {
    const CONF = D.conf, box = $("#cm-conf");
    let h = `<div class="matrice"><div class="tete" style="font-size:12px;color:var(--pale)">vrai ↓ prédit →</div>${CLS.map(c => `<div class="tete" style="color:${COUL[c]}">${c}</div>`).join("")}`;
    CONF.forEach((row, i) => { h += `<div class="tete" style="color:${COUL[CLS[i]]};justify-items:end;padding-right:10px">${CLS[i]}</div>`;
      row.forEach((v, j) => { const bg = i === j ? `rgba(146,137,214,${.1 + v / 90 * .45})` : v ? `rgba(224,106,114,${.25 + v * .18})` : "rgba(255,255,255,.025)";
        h += `<div class="case" data-i="${i}" data-j="${j}" style="background:${bg};color:${v ? "var(--encre)" : "var(--pale)"}">${v}</div>`; }); });
    box.innerHTML = h + "</div>";
    const n = i => CONF[i].reduce((a, b) => a + b, 0);
    $$(".case", box).forEach(c => c.onmouseenter = () => { const i = +c.dataset.i, j = +c.dataset.j, v = CONF[i][j];
      $("#cm-txt").innerHTML = i === j ? `<b style="color:${COUL[CLS[i]]}">${CLS[i]}</b> : ${v} trames sur ${n(i)} bien reconnues (rappel ${fr(v / n(i) * 100, 1)} %).`
        : v ? `${v} trame${v > 1 ? "s" : ""} <b style="color:${COUL[CLS[i]]}">${CLS[i]}</b> prise${v > 1 ? "s" : ""} pour <b style="color:${COUL[CLS[j]]}">${CLS[j]}</b>.` : `Jamais de ${CLS[i]} pris pour ${CLS[j]}.`; });
    $("#cm-txt").innerHTML = "5 erreurs vont vers <b>none</b> : brouilleurs trop faibles. 3 pulses étroits sont pris pour des spots.";
  }, entree: d => compte(d) };

  /* ───────── 6h. erreurs selon JSR / JNR + Grad-CAM ───────── */
  const AXE = {
    jsr: { t: "JSR = brouilleur / notre signal (dB)", txt: "Les 8 erreurs ont un JSR ≤ 2,3 dB : le brouilleur est <b>plus faible que notre signal</b>. Dès 5 dB : 100 %." },
    jnr: { t: "JNR = brouilleur / bruit (dB)", txt: "Sous 5 dB, le brouilleur se perd dans le bruit : 87 %. Au-dessus de 20 dB : 99 %." },
  };
  const GC = {
    none: "Pas de brouilleur : il regarde <b>notre propre signal</b>, la bande horizontale, pour conclure « rien d'autre ».",
    spot: "Toute l'attention est sur <b>la raie fine</b>, rien d'autre.",
    sweep: "La chaleur suit <b>les diagonales</b> du balayage.",
    pulse: "Il regarde <b>les salves verticales</b>, là où le brouilleur s'allume.",
    barrage: "Il regarde <b>le bord du bloc de bruit</b> : la limite entre zone brouillée et zone propre.",
  };
  H["cnn-erreurs"] = {
    init() {
      puces($("#ce-axe"), [["jsr", "JSR"], ["jnr", "JNR"]], "jsr", v => H["cnn-erreurs"].barres(v));
      puces($("#gc-cls"), CLS.map(k => [k, k, COUL[k]]), "sweep", v => {
        ["spec", "cam"].forEach(n => { const im = $("#gc-" + n); im.style.opacity = 0; setTimeout(() => { im.src = `soutenance/img/gc_${v}_${n}.jpg`; im.style.opacity = 1; }, 200); });
        $("#gc-txt").innerHTML = GC[v]; });
      $$("#gc-spec,#gc-cam").forEach(im => im.style.transition = "opacity .2s");
      $("#gc-txt").innerHTML = GC.sweep;
    },
    barres(axe) {
      const rows = D[axe], box = $("#ce-barres"); box.innerHTML = "";
      const W = 640, Hh = 270, m = { l: 50, b: 44, t: 14 }, s = svgG(box, W, Hh), b = bulle(box);
      const bw = (W - m.l - 10) / rows.length, py = v => Hh - m.b - (v - .6) / .46 * (Hh - m.b - m.t);
      [.6, .7, .8, .9, 1].forEach(t => { el("line", { x1: m.l, x2: W - 10, y1: py(t), y2: py(t), class: "grillage" }, s);
        el("text", { x: m.l - 8, y: py(t) + 4, "text-anchor": "end" }, s).textContent = fr(t * 100, 0) + " %"; });
      rows.forEach(([c, v, n], k) => {
        const x = m.l + k * bw + 10, w = bw - 20, col = v < .9 ? "#bf9f62" : v < .99 ? VIO : "#4f9fb4";
        const r = el("rect", { x, width: w, rx: 3, y: Hh - m.b, height: 0, fill: col, opacity: .85 }, s);
        r.style.transition = `all .8s ${k * 70}ms cubic-bezier(.2,.7,.2,1)`;
        setTimeout(() => { r.setAttribute("y", py(v)); r.setAttribute("height", Hh - m.b - py(v)); }, 80);
        el("text", { x: x + w / 2, y: py(v) - 8, "text-anchor": "middle", fill: "#fff", "font-size": 14 }, s).textContent = fr(v * 100, 1) + " %";
        el("text", { x: x + w / 2, y: Hh - m.b + 18, "text-anchor": "middle" }, s).textContent = c;
        r.addEventListener("mouseenter", () => { const sc = box.getBoundingClientRect().width / W / (window.ECHELLE || 1);
          montreBulle(b, `${axe.toUpperCase()} ${c} dB : <b>${fr(v * 100, 1)} %</b><br><span class="d">${n} trames</span>`, x * sc, py(v) * sc - 56); });
        r.addEventListener("mouseleave", () => b.style.opacity = 0);
      });
      el("text", { x: W - 10, y: Hh - 4, "text-anchor": "end" }, s).textContent = AXE[axe].t + " →";
      $("#ce-axe-txt").innerHTML = AXE[axe].txt;
      $$("#ce-axe .puce").forEach(p => p.classList.toggle("on", p.dataset.v === axe));
    },
    entree() { H["cnn-erreurs"].barres($("#ce-axe .puce.on")?.dataset.v || "jsr"); },
  };
})();
