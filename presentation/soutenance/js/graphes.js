/* Graphiques et éléments interactifs des diapos.
   Chiffres : rapport/scripts/chiffres.json (recopiés ici) et data/donnees.js (calculé par scripts/donnees_soutenance.py). */
(() => {
  const D = window.DONNEES || {};
  const H = (window.DIAPOS = window.DIAPOS || {});
  const CLS = ["none", "spot", "sweep", "pulse", "barrage"];
  const COUL = { none: "#8e9bb0", spot: "#e07f86", sweep: "#d8b56f", pulse: "#a397e6", barrage: "#6fc4d8" };
  const NS = "http://www.w3.org/2000/svg";
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const fr = (v, d = 1) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent?.appendChild(e); return e; };
  const svgG = (box, w, h) => { const s = el("svg", { viewBox: `0 0 ${w} ${h}`, class: "graph", width: w, height: h }); s.style.width = "100%"; s.style.height = "auto"; box.appendChild(s); return s; };
  const bulle = box => { let b = box.querySelector(".bulle"); if (!b) { b = document.createElement("div"); b.className = "bulle"; box.appendChild(b); } return b; };
  const montreBulle = (b, html, x, y) => { b.innerHTML = html; b.style.left = x + "px"; b.style.top = y + "px"; b.style.opacity = 1; };

  /* compteurs animés [data-compte] à chaque entrée de diapo */
  const compte = diapo => $$("[data-compte]", diapo).forEach(s => {
    const fin = +s.dataset.compte, dec = +s.dataset.dec || 0, t0 = performance.now() + 350;
    const tick = t => { const p = Math.max(0, Math.min(1, (t - t0) / 1400)), e = 1 - (1 - p) ** 3;
      s.textContent = fr(fin * e, dec); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const avecCompteurs = id => { H[id] = H[id] || {}; const old = H[id].entree; H[id].entree = d => { compte(d); old?.(d); }; };

  /* graphique en lignes, axe x linéaire ou log, survol = valeurs */
  function lignes(box, o) {
    const W = o.w ?? 640, Hh = o.h ?? 300, m = { l: 54, r: 16, t: 14, b: o.legende ? 60 : 38 };
    box.innerHTML = ""; const s = svgG(box, W, Hh), b = bulle(box);
    const X = o.xlog ? v => Math.log10(v) : v => v;
    const xs = o.x.map(X), x0 = Math.min(...xs), x1 = Math.max(...xs);
    const px = v => m.l + (X(v) - x0) / (x1 - x0) * (W - m.l - m.r);
    const py = v => Hh - m.b - (v - o.ymin) / (o.ymax - o.ymin) * (Hh - m.t - m.b);
    for (const t of o.yticks) { el("line", { x1: m.l, x2: W - m.r, y1: py(t), y2: py(t), class: "grillage" }, s);
      el("text", { x: m.l - 8, y: py(t) + 4, "text-anchor": "end" }, s).textContent = o.yfmt ? o.yfmt(t) : t; }
    for (const t of o.xticks) el("text", { x: px(t), y: Hh - m.b + 20, "text-anchor": "middle" }, s).textContent = o.xfmt ? o.xfmt(t) : t;
    el("line", { x1: m.l, x2: W - m.r, y1: Hh - m.b, y2: Hh - m.b, class: "axe" }, s);
    if (o.xlabel) el("text", { x: W - m.r, y: Hh - m.b + 38, "text-anchor": "end" }, s).textContent = o.xlabel;
    o.series.forEach(se => {
      const d = o.x.map((x, k) => `${k ? "L" : "M"}${px(x).toFixed(1)},${py(Math.max(o.ymin, se.y[k])).toFixed(1)}`).join("");
      const p = el("path", { d, fill: "none", stroke: se.c, "stroke-width": 2.4, "stroke-dasharray": se.dash || "" }, s);
      const L = p.getTotalLength?.() || 1000; if (!se.dash) { p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
        p.style.transition = "stroke-dashoffset 1.4s cubic-bezier(.3,.7,.2,1)"; requestAnimationFrame(() => requestAnimationFrame(() => p.style.strokeDashoffset = 0)); }
      o.x.forEach((x, k) => el("circle", { cx: px(x), cy: py(Math.max(o.ymin, se.y[k])), r: 3, fill: se.c }, s));
    });
    if (o.marque) el("line", { x1: px(o.marque), x2: px(o.marque), y1: m.t, y2: Hh - m.b, stroke: "rgba(255,255,255,.3)", "stroke-dasharray": "3 4" }, s);
    const guide = el("line", { y1: m.t, y2: Hh - m.b, stroke: "rgba(134,214,232,.35)", opacity: 0 }, s);
    s.addEventListener("mousemove", e => {
      const r = s.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * W;
      let k = 0; o.x.forEach((x, j) => { if (Math.abs(px(x) - mx) < Math.abs(px(o.x[k]) - mx)) k = j; });
      guide.setAttribute("x1", px(o.x[k])); guide.setAttribute("x2", px(o.x[k])); guide.setAttribute("opacity", 1);
      const sc = r.width / W / (window.ECHELLE || 1);
      montreBulle(b, `<span class="d">${o.xnom}</span> ${o.xfmt ? o.xfmt(o.x[k]) : o.x[k]}<br>` + o.series.map(se =>
        `<span style="color:${se.c}">●</span> ${se.nom} : ${o.yfmt ? o.yfmt(se.y[k]) : se.y[k]}`).join("<br>"), px(o.x[k]) * sc + 14, m.t * sc);
    });
    s.addEventListener("mouseleave", () => { guide.setAttribute("opacity", 0); b.style.opacity = 0; });
    if (o.legende) o.series.forEach((se, k) => {
      el("rect", { x: m.l + k * 180, y: Hh - 9, width: 14, height: 3, fill: se.c }, s);
      el("text", { x: m.l + 20 + k * 180, y: Hh - 4 }, s).textContent = se.nom;
    });
  }

  /* barres horizontales simples */
  function barresH(box, rows, o = {}) {
    box.innerHTML = rows.map(r => `<div style="display:grid;grid-template-columns:${o.lw ?? 190}px 1fr 64px;gap:12px;align-items:center;margin:7px 0">
      <span class="${o.mono ? "mono" : ""}" style="font-size:${o.fs ?? 15}px;color:var(--doux)">${r.nom}</span>
      <span style="height:${o.h ?? 10}px;background:rgba(255,255,255,.05);border-radius:6px;overflow:hidden">
        <i style="display:block;height:100%;width:0;background:${r.c ?? "var(--cyan)"};border-radius:6px;transition:width 1.2s cubic-bezier(.2,.7,.2,1)" data-w="${r.w}"></i></span>
      <span class="mono" style="font-size:15px;text-align:right">${r.txt}</span></div>`).join("");
    setTimeout(() => $$("i[data-w]", box).forEach(i => i.style.width = i.dataset.w + "%"), 300);
  }

  FORMES.blob($("#blob-voile"), { id: "bv", c1: "#7fd3e6", c2: "#141c44", alpha: .6, couches: 9 });

  /* ───────── 1. titre ───────── */
  H.titre = { init() {
    FORMES.montagnes($("#mont-titre"));
    FORMES.blob($("#blob-titre"), { id: "bt", c1: "#a6e9f5", c2: "#1d2f66", alpha: .45 });
    FORMES.parallaxe($("#cameleon"), 16);
  } };

  /* ───────── 2. problème ───────── */
  H.probleme = { init: d => $$("canvas[data-cascade]", d).forEach(c => FORMES.cascade(c, c.dataset.cascade)) };

  /* ───────── 4. spectrogrammes ───────── */
  const SPEC = {
    none: "Seulement <b>notre signal</b> : la bande horizontale, posée sur le bruit.",
    spot: "Une <b>raie fine et constante</b>, toujours à la même fréquence.",
    sweep: "Des <b>diagonales en dents de scie</b> : la raie balaie la bande.",
    pulse: "Des <b>bandes verticales</b> : le brouilleur s'allume et s'éteint.",
    barrage: "Un <b>large bloc</b> sur 80 à 95 % de la bande. Seuls les bords restent propres.",
  };
  H.spectres = { init(d) {
    const img = $("#spec-img"), txt = $("#spec-txt");
    const choisir = c => { $$("#spec-puces .puce").forEach(b => b.classList.toggle("on", b.dataset.c === c));
      img.style.opacity = 0; setTimeout(() => { img.src = `soutenance/img/spec_${c}.png`; img.style.opacity = 1; }, 220); txt.innerHTML = SPEC[c]; };
    $$("#spec-puces .puce").forEach(b => b.onclick = () => choisir(b.dataset.c));
    txt.innerHTML = SPEC.none;
  } };

  /* ───────── 5. solution : impulsion qui parcourt la chaîne ───────── */
  H.solution = { init(d) {
    const st = document.createElement("style");
    st.textContent = `#chaine .rond::after{content:"";position:absolute;inset:-1px;border-radius:50%;border:1px solid var(--cyan);opacity:0;animation:onde 4.5s infinite}
      #chaine .etape:nth-of-type(2) .rond::after{animation-delay:.9s}#chaine .etape:nth-of-type(3) .rond::after{animation-delay:1.8s}
      #chaine .etape:nth-of-type(4) .rond::after{animation-delay:2.7s}#chaine .etape:nth-of-type(5) .rond::after{animation-delay:3.6s}
      @keyframes onde{0%{opacity:.9;transform:scale(1)}30%{opacity:0;transform:scale(1.45)}100%{opacity:0}}
      #chaine .goutte{position:absolute;top:56px;left:5%;width:9px;height:9px;border-radius:50%;background:#dff8ff;box-shadow:0 0 14px 3px rgba(134,214,232,.8);animation:coule 4.5s linear infinite;z-index:2}
      @keyframes coule{0%{left:5%;opacity:0}6%{opacity:1}94%{opacity:1}100%{left:95%;opacity:0}}`;
    document.head.appendChild(st);
    const g = document.createElement("i"); g.className = "goutte"; $("#chaine").appendChild(g);
  } };

  /* ───────── 6. CNN ───────── */
  H.cnn = { init: () => FORMES.blob($("#blob-cnn"), { id: "bc", c1: "#c3bdf5", c2: "#221d55", alpha: .5 }) };

  /* ───────── 7. SVM : spectrogramme → 22 nombres → 5 probabilités ───────── */
  H.svm = {
    init() {
      const h = [.42, .18, .55, .12, .3, .2, .64, .35, .5, .27, .44, .52, .78, .96, .4, .7, .2, .88, .61, .33, .47, .72];
      $("#barres22").innerHTML = h.map((v, k) => `<i style="flex:1;height:4%;background:linear-gradient(180deg,var(--cyan),rgba(61,147,173,.35));border-radius:3px 3px 0 0;transition:height .9s ${.6 + k * .04}s cubic-bezier(.2,.7,.2,1)" data-h="${v * 100}"></i>`).join("");
      const p = { none: .002, spot: .003, sweep: .99, pulse: .004, barrage: .001 };
      $("#sortie5").innerHTML = CLS.map(c => `<div style="display:grid;grid-template-columns:80px 1fr 50px;gap:10px;align-items:center;font-size:17px">
        <span style="color:${COUL[c]}">${c}</span><span style="height:8px;background:rgba(255,255,255,.05);border-radius:4px;overflow:hidden">
        <i style="display:block;height:100%;width:0;background:${COUL[c]};transition:width 1s 1.7s" data-w="${Math.max(2, p[c] * 100)}"></i></span>
        <span class="mono" style="font-size:14px;color:${c === "sweep" ? "var(--encre)" : "var(--pale)"}">${fr(p[c], 2)}</span></div>`).join("");
    },
    entree(d) {
      $$("#barres22 i").forEach(i => i.style.height = "4%"); $$("#sortie5 i").forEach(i => i.style.width = 0);
      setTimeout(() => { $$("#barres22 i").forEach(i => i.style.height = i.dataset.h + "%"); $$("#sortie5 i").forEach(i => i.style.width = i.dataset.w + "%"); }, 60);
    },
  };

  /* ───────── 8. caractéristiques : médianes par classe ───────── */
  const MED = [
    { k: "on_off_contrast_db", nom: "contraste marche/arrêt (dB)", v: [1.383, 3.95, 1.493, 10.526, 0.928],
      t: "Le <b>pulse</b> alterne marche et arrêt : 10,5 dB de contraste, contre environ 1 dB pour les autres." },
    { k: "otsu_eta", nom: "séparation en deux niveaux", v: [0.639, 0.651, 0.634, 0.897, 0.641], min: .55,
      t: "Deux niveaux de puissance bien séparés : seul le <b>pulse</b> dépasse 0,85." },
    { k: "sk_max", nom: "kurtosis spectral max (log)", v: [0.073, 0.158, 69.051, 3.794, 0.368], log: true,
      t: "Une raie qui traverse une case la rend très intermittente : kurtosis de 69 pour le <b>sweep</b>." },
    { k: "psd_par_db", nom: "crête / moyenne du spectre (dB)", v: [6.16, 14.172, 4.629, 8.299, 1.856],
      t: "Le <b>spot</b> concentre sa puissance (14 dB) ; le <b>barrage</b>, plat, tombe à 1,9 dB." },
    { k: "rx_power_over_noise_db", nom: "puissance reçue / bruit (dB)", v: [6.535, 15.969, 16.433, 15.85, 17.67],
      t: "Mesure radiométrique : environ <b>+10 dB</b> dès qu'un brouilleur est présent, quel qu'il soit." },
  ];
  H.carac = { init() {
    const box = $("#carac-graph"), pu = $("#carac-puces");
    pu.innerHTML = MED.map((m, j) => `<button class="puce mono${j ? "" : " on"}" style="font-size:13px" data-j="${j}">${m.k}</button>`).join("");
    const W = 760, Hh = 300, s = svgG(box, W, Hh);
    const barres = CLS.map((c, k) => {
      const x = 70 + k * 140;
      const r = el("rect", { x, width: 84, rx: 5, fill: COUL[c], opacity: .85, y: Hh - 40, height: 0 }, s);
      r.style.transition = "y .8s cubic-bezier(.2,.7,.2,1), height .8s cubic-bezier(.2,.7,.2,1)";
      const v = el("text", { x: x + 42, "text-anchor": "middle", y: Hh - 48 }, s); v.style.transition = "y .8s cubic-bezier(.2,.7,.2,1)";
      v.style.fill = "#e4ebf4"; v.style.fontFamily = "var(--f-code)";
      el("text", { x: x + 42, y: Hh - 14, "text-anchor": "middle" }, s).textContent = c;
      return { r, v };
    });
    el("line", { x1: 50, x2: W - 20, y1: Hh - 40, y2: Hh - 40, class: "axe" }, s);
    const choisir = j => {
      const m = MED[j]; $$(".puce", pu).forEach(b => b.classList.toggle("on", +b.dataset.j === j));
      const f = m.log ? v => Math.log10(v) + 1.3 : v => v - (m.min ?? 0);
      const mx = Math.max(...m.v.map(f));
      m.v.forEach((v, k) => { const h = Math.max(4, f(v) / mx * 220);
        barres[k].r.setAttribute("y", Hh - 40 - h); barres[k].r.setAttribute("height", h);
        barres[k].v.setAttribute("y", Hh - 48 - h); barres[k].v.textContent = fr(v, v >= 10 ? 1 : 2); });
      $("#carac-txt").innerHTML = m.t;
    };
    $$(".puce", pu).forEach(b => b.onclick = () => choisir(+b.dataset.j));
    H.carac.choisir = choisir;
  }, entree() { setTimeout(() => H.carac.choisir(0), 400); } };

  /* ───────── 9. sélection ───────── */
  const F22 = ["sfm", "est_occupied_bw_frac", "psd_par_db", "n_regions", "widest_region_frac", "maxhold_occ_frac", "maxhold_minus_avg_occ",
    "env_cv", "env_kurtosis", "otsu_eta", "on_off_contrast_db", "est_duty", "peak_contrast_db", "track_continuity", "centroid_std_frac",
    "acf_peak", "est_sweep_period_s", "sk_max", "sk_mean", "tf_entropy", "tf_kurtosis_db", "rx_power_over_noise_db"];
  H.selection = {
    init() {
      const st = document.createElement("style");
      st.textContent = `#chips22 .puce{font-family:var(--f-code);font-size:12px;padding:5px 10px;cursor:default}
        #chips22 .puce.barre{transition:all .6s;color:var(--rouge);border-color:rgba(224,106,114,.5);text-decoration:line-through;opacity:.55}`;
      document.head.appendChild(st);
      $("#chips22").innerHTML = F22.map(f => `<span class="puce" data-f="${f}">${f}</span>`).join("");
      barresH($("#log-gain"), [], {});
      H.selection.gain = () => {
        const box = $("#log-gain"); box.innerHTML = '<div class="etiq">Validation croisée à 5 plis</div>';
        const d = document.createElement("div"); box.appendChild(d);
        barresH(d, [{ nom: "sans log", w: (0.9733 - .96) / .03 * 100, txt: "97,33 %", c: "var(--pale)" },
                    { nom: "log signé", w: (0.9805 - .96) / .03 * 100, txt: "98,05 %" }], { lw: 110, h: 12 });
      };
    },
    entree() {
      $$("#chips22 .puce").forEach(p => p.classList.remove("barre"));
      setTimeout(() => ["env_cv", "widest_region_frac"].forEach(f => $(`#chips22 [data-f="${f}"]`).classList.add("barre")), 1500);
      H.selection.gain();
    },
  };

  /* ───────── 10. astuce du noyau : vraie démo 2D pré-calculée (scikit-learn) ───────── */
  H.noyau = { init() {
    const k = D.demo2d; if (!k) return;
    const cv = $("#k-canvas"), ctx = cv.getContext("2d"), W = cv.width, Hc = cv.height;
    const off = document.createElement("canvas"); off.width = k.W; off.height = k.H; const octx = off.getContext("2d");
    const rgb = c => [1, 3, 5].map(j => parseInt(COUL[c].slice(j, j + 2), 16));
    const px = x => (x - k.lo[0]) / (k.hi[0] - k.lo[0]) * W, py = y => (k.hi[1] - y) / (k.hi[1] - k.lo[1]) * Hc;
    $("#k-legende").innerHTML = CLS.map(c => `<span class="puce" data-k style="--k:${COUL[c]};cursor:default;font-size:13px;padding:4px 11px">${c}</span>`).join("");
    let prec = null;
    const dessine = () => {
      const C = k.C[+$("#k-C").value], g = k.gamma[+$("#k-g").value], m = k.cartes[`${C}_${g}`];
      $("#k-Cv").textContent = C; $("#k-gv").textContent = g;
      const im = octx.createImageData(k.W, k.H);
      for (let j = 0; j < m.z.length; j++) { const [r, gg, b] = rgb(CLS[+m.z[j]]); im.data.set([r * .42, gg * .42, b * .42, 255], j * 4); }
      octx.putImageData(im, 0, 0);
      const nouveau = document.createElement("canvas"); nouveau.width = W; nouveau.height = Hc;
      const n = nouveau.getContext("2d"); n.imageSmoothingEnabled = true; n.filter = "blur(2px)"; n.drawImage(off, 0, 0, W, Hc); n.filter = "none";
      n.fillStyle = "rgba(4,8,18,.25)"; n.fillRect(0, 0, W, Hc);
      k.x.forEach(([x, y], j) => { n.beginPath(); n.arc(px(x), py(y), 3.6, 0, 7); n.fillStyle = COUL[CLS[k.y[j]]]; n.fill();
        n.lineWidth = 1; n.strokeStyle = "rgba(4,8,18,.9)"; n.stroke(); });
      n.font = "14px League Spartan, sans-serif"; n.fillStyle = "rgba(228,235,244,.7)";
      n.fillText("crête / moyenne du spectre →", W - 210, Hc - 12);
      n.save(); n.translate(16, 170); n.rotate(-Math.PI / 2); n.fillText("contraste marche/arrêt →", 0, 0); n.restore();
      const t0 = performance.now(), ancien = prec;
      const fondu = t => { const a = Math.min(1, (t - t0) / 320); ctx.clearRect(0, 0, W, Hc);
        if (ancien) { ctx.globalAlpha = 1; ctx.drawImage(ancien, 0, 0); } ctx.globalAlpha = a; ctx.drawImage(nouveau, 0, 0); ctx.globalAlpha = 1;
        if (a < 1) requestAnimationFrame(fondu); };
      requestAnimationFrame(fondu); prec = nouveau;
      const ecart = m.train - m.cv;
      const etat = m.cv >= .78 && ecart < .1 ? ["bon compromis", "var(--cyan)"] : ecart >= .1 ? ["sur-apprentissage", "var(--rouge)"] : ["sous-apprentissage", "var(--c-sweep)"];
      $("#k-etat").innerHTML = `<div class="etiq" style="margin-bottom:6px;color:${etat[1]}">${etat[0]}</div>
        <div class="mono" style="font-size:15px;line-height:1.7">entraînement ${fr(m.train * 100, 1)} %<br>validation croisée ${fr(m.cv * 100, 1)} %<br><span class="d">vecteurs de support ${m.sv}</span></div>`;
    };
    $("#k-C").oninput = $("#k-g").oninput = dessine; dessine();
  } };

  /* ───────── 11. grille C × γ ───────── */
  H.grille = { init() {
    const g = D.grille; if (!g) return;
    const box = $("#g-heat"), n = g.C.length, cs = 43, m = { l: 74, t: 6, b: 52 }, W = m.l + n * cs + 10, Hh = m.t + n * cs + m.b;
    const s = svgG(box, W, Hh), b = bulle(box);
    const pal = [[12, 22, 42], [26, 64, 96], [50, 116, 146], [112, 182, 204]];
    const col = v => { const t = Math.max(0, Math.min(1, (v - .6) / .39)) * (pal.length - 1), k = Math.min(pal.length - 2, Math.floor(t)), f = t - k;
      return `rgb(${pal[k].map((c, j) => Math.round(c + (pal[k + 1][j] - c) * f)).join(",")})`; };
    const fmt = v => v >= 1 ? fr(v, 0) : v >= .01 ? fr(v, v >= .1 ? 1 : 2) : v.toExponential(0).replace("e", "e");
    let best = [0, 0];
    g.acc.forEach((row, gi) => row.forEach((v, ci) => {
      if (v > g.acc[best[0]][best[1]]) best = [gi, ci];
      const x = m.l + ci * cs, y = m.t + (n - 1 - gi) * cs;
      const r = el("rect", { x: x + 1, y: y + 1, width: cs - 2, height: cs - 2, rx: 4, fill: col(v), opacity: 0 }, s);
      r.style.transition = `opacity .5s ${(ci + (n - gi)) * 35}ms`; r.classList.add("cel");
      const t = el("text", { x: x + cs / 2, y: y + cs / 2 + 4, "text-anchor": "middle" }, s); t.textContent = Math.round(v * 100);
      t.style.fill = v > .965 ? "#061220" : "#cfe2ee"; t.style.fontSize = "12px"; t.style.pointerEvents = "none";
      r.addEventListener("mouseenter", () => { const sc = box.getBoundingClientRect().width / W / (window.ECHELLE || 1);
        montreBulle(b, `C = ${fmt(g.C[ci])} · γ = ${fmt(g.gamma[gi])}<br><b>${fr(v * 100, 1)} %</b>`, (x + cs) * sc, y * sc - 10); });
      r.addEventListener("mouseleave", () => b.style.opacity = 0);
    }));
    const [bg, bc] = best;
    el("rect", { x: m.l + bc * cs, y: m.t + (n - 1 - bg) * cs, width: cs, height: cs, rx: 5, fill: "none", stroke: "#fff", "stroke-width": 2 }, s);
    g.C.forEach((c, ci) => ci % 2 === 0 && (el("text", { x: m.l + ci * cs + cs / 2, y: m.t + n * cs + 18, "text-anchor": "middle" }, s).textContent = fmt(c)));
    g.gamma.forEach((v, gi) => gi % 2 === 0 && (el("text", { x: m.l - 8, y: m.t + (n - 1 - gi) * cs + cs / 2 + 4, "text-anchor": "end" }, s).textContent = fmt(v)));
    el("text", { x: m.l + n * cs / 2, y: Hh - 6, "text-anchor": "middle" }, s).textContent = "C  (prix d'une erreur) →";
    const ty = el("text", { x: 14, y: m.t + n * cs / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${m.t + n * cs / 2})` }, s); ty.textContent = "γ  (portée d'un exemple) →";
    const nk = D.noyaux; barresH($("#g-noyaux"), Object.entries(nk).map(([k, v]) => ({ nom: k, w: (v - .97) / .02 * 100, txt: fr(v * 100, 1) + " %", c: k === "RBF" ? "var(--cyan)" : "var(--pale)" })), { lw: 110, h: 10 });
    $("#g-noyaux").insertAdjacentHTML("beforeend", '<p class="petit" style="margin-top:8px">Axe de 97 à 99 %. Le linéaire est presque aussi bon : les caractéristiques rendent déjà les classes presque séparables.</p>');
  }, entree(d) { $$(".cel", d).forEach(r => r.setAttribute("opacity", 0)); setTimeout(() => $$(".cel", d).forEach(r => r.setAttribute("opacity", 1)), 80); } };

  /* ───────── 12. courbes ───────── */
  const pct = v => fr(v * 100, 0) + " %";
  const fmtLog = v => v >= 1 ? fr(v, 0) : v >= .001 ? String(+v.toPrecision(1)).replace(".", ",") : v.toExponential(0);
  H.courbes = {
    init() {
      const vtxt = { C: "C trop petit : sous-apprentissage. Au-delà de 1000, la validation croisée redescend doucement.",
        gamma: "γ trop grand : 100 % à l'entraînement mais la validation croisée s'effondre, chaque trame devient une île." };
      H.courbes.val = p => {
        $$("#c-val-puces .puce").forEach(b => b.classList.toggle("on", b.dataset.p === p));
        const v = D.validation[p];
        lignes($("#c-val"), { x: v.x, xlog: true, ymin: p === "C" ? .7 : .2, ymax: 1.01, yticks: p === "C" ? [.7, .8, .9, 1] : [.2, .4, .6, .8, 1], yfmt: pct,
          xticks: p === "C" ? [.01, 1, 100, 1e4] : [1e-4, .001, .01, .1, 1, 10], xfmt: fmtLog, xnom: p === "C" ? "C" : "γ",
          marque: p === "C" ? 1000 : .0032, legende: true,
          series: [{ nom: "entraînement", y: v.train, c: "#a397e6" }, { nom: "validation croisée", y: v.cv, c: "#86d6e8" }] });
        $("#c-val-txt").textContent = vtxt[p];
      };
      $$("#c-val-puces .puce").forEach(b => b.onclick = () => H.courbes.val(b.dataset.p));
    },
    entree() {
      lignes($("#c-app"), { x: [134, 355, 576, 796, 1017, 1238, 1459, 1680], ymin: .9, ymax: 1.005, yticks: [.9, .95, 1], yfmt: v => fr(v * 100, 1) + " %",
        xticks: [200, 600, 1000, 1400], xnom: "trames", xlabel: "trames d'entraînement", legende: true,
        series: [{ nom: "entraînement", y: [1, .9944, .9944, .995, .9947, .994, .9945, .9944], c: "#a397e6" },
                 { nom: "validation croisée", y: [.9186, .9619, .9695, .9771, .9781, .981, .9857, .9862], c: "#86d6e8" }] });
      H.courbes.val("C");
    },
  };

  /* ───────── 13. résultats : matrice de confusion ───────── */
  const CONF = [[88, 2, 0, 0, 0], [0, 89, 0, 0, 1], [0, 0, 90, 0, 0], [2, 1, 0, 86, 1], [0, 0, 0, 0, 90]];
  H.resultats = { init() {
    const box = $("#m-conf");
    let h = `<div class="matrice"><div class="tete" style="font-size:12px;color:var(--pale)">vrai ↓ prédit →</div>${CLS.map(c => `<div class="tete" style="color:${COUL[c]}">${c}</div>`).join("")}`;
    CONF.forEach((row, i) => { h += `<div class="tete" style="color:${COUL[CLS[i]]};justify-items:end;padding-right:10px">${CLS[i]}</div>`;
      row.forEach((v, j) => { const bg = i === j ? `rgba(134,214,232,${.1 + v / 90 * .45})` : v ? `rgba(224,106,114,${.25 + v * .18})` : "rgba(255,255,255,.025)";
        h += `<div class="case" data-i="${i}" data-j="${j}" style="background:${bg};color:${v ? "var(--encre)" : "var(--pale)"}">${v}</div>`; }); });
    box.innerHTML = h + "</div>";
    $$(".case", box).forEach(c => c.onmouseenter = () => { const i = +c.dataset.i, j = +c.dataset.j, v = CONF[i][j];
      $("#m-txt").innerHTML = i === j ? `<b style="color:${COUL[CLS[i]]}">${CLS[i]}</b> : ${v} trames sur 90 bien reconnues (rappel ${fr(v / 90 * 100, 1)} %).`
        : v ? `${v} trame${v > 1 ? "s" : ""} <b style="color:${COUL[CLS[i]]}">${CLS[i]}</b> prise${v > 1 ? "s" : ""} pour <b style="color:${COUL[CLS[j]]}">${CLS[j]}</b>.` : `Jamais de ${CLS[i]} pris pour ${CLS[j]}.`; });
    $("#m-txt").innerHTML = "Le pulse est la classe la plus difficile : 4 erreurs, toutes à faible JNR ou à la frontière du spot.";
  } };
  avecCompteurs("resultats");

  /* ───────── 14. erreurs : exactitude selon le JNR, importance ───────── */
  const JNR = [[-2, .345, 55], [2, .801, 391], [6, .823, 164], [10, .91, 234], [14, .96, 323], [18, .963, 324], [22, .966, 206], [26, .993, 144],
    [30, .983, 118], [34, 1, 125], [38, .99, 105], [42, 1, 67], [46, .981, 53], [50, 1, 51], [54, 1, 27], [58, 1, 10]];
  H.erreurs = { entree() {
    const box = $("#e-jnr"); box.innerHTML = ""; const W = 760, Hh = 330, m = { l: 50, b: 40, t: 12 }, s = svgG(box, W, Hh), b = bulle(box);
    const bw = (W - m.l - 10) / JNR.length, py = v => Hh - m.b - (v - .3) / .7 * (Hh - m.b - m.t);
    [.4, .6, .8, 1].forEach(t => { el("line", { x1: m.l, x2: W - 10, y1: py(t), y2: py(t), class: "grillage" }, s);
      el("text", { x: m.l - 8, y: py(t) + 4, "text-anchor": "end" }, s).textContent = pct(t); });
    JNR.forEach(([c, v, n], k) => {
      const x = m.l + k * bw + 4, col = v < .5 ? "#c86a72" : v < .9 ? "#bf9f62" : "#4f9fb4";
      const r = el("rect", { x, width: bw - 8, rx: 3, y: Hh - m.b, height: 0, fill: col, opacity: .8 }, s);
      r.style.transition = `all .8s ${k * 45}ms cubic-bezier(.2,.7,.2,1)`;
      setTimeout(() => { r.setAttribute("y", py(v)); r.setAttribute("height", Hh - m.b - py(v)); }, 120);
      if (k % 2 === 0) el("text", { x: x + (bw - 8) / 2, y: Hh - m.b + 18, "text-anchor": "middle" }, s).textContent = c;
      r.addEventListener("mouseenter", () => { const sc = box.getBoundingClientRect().width / W / (window.ECHELLE || 1);
        montreBulle(b, `JNR ≈ ${c} dB : <b>${fr(v * 100, 1)} %</b><br><span class="d">${n} trames</span>`, x * sc, py(v) * sc - 52); });
      r.addEventListener("mouseleave", () => b.style.opacity = 0);
    });
    el("text", { x: W - 10, y: Hh - 4, "text-anchor": "end" }, s).textContent = "JNR (dB) →";
    const imp = [["psd_par_db", .224], ["rx_power_over_noise_db", .188], ["sk_max", .169], ["sfm", .129], ["track_continuity", .122], ["on_off_contrast_db", .119]];
    barresH($("#e-imp"), imp.map(([n, v]) => ({ nom: n, w: v / .24 * 100, txt: "−" + fr(v * 100, 1) })), { lw: 200, mono: true, fs: 13, h: 8 });
    $("#e-imp").insertAdjacentHTML("beforeend", '<p class="petit" style="margin-top:6px">points d\'exactitude perdus quand on mélange la colonne</p>');
  } };

  /* ───────── 15. verdict ───────── */
  (() => { const st = document.createElement("style");
    st.textContent = `#duel th{font-family:var(--f-titre);font-weight:600;font-size:24px;text-align:left;padding:14px 28px;color:var(--cyan)}
      #duel td{padding:13px 28px;border-top:1px solid var(--bord)} #duel td:first-child{color:var(--doux);width:30%}`;
    document.head.appendChild(st); })();

  /* ───────── 16. estimateurs : mini-animations ───────── */
  H.estimateurs = { init: d => $$("canvas.est", d).forEach(cv => {
    const ctx = cv.getContext("2d"), W = cv.width, Hc = cv.height, type = cv.dataset.est;
    FORMES.boucle(cv, t => {
      ctx.clearRect(0, 0, W, Hc); ctx.lineWidth = 1.6;
      if (type === "duty") {             // enveloppe à deux niveaux + seuil d'Otsu
        const per = 110, d = .36, off = t * 40;
        ctx.beginPath();
        for (let x = 0; x < W; x += 2) { const on = ((x + off) % per) / per < d; const y = (on ? 50 : 120) + Math.sin(x * 1.3 + t * 9) * 4 + Math.sin(x * .37) * 3;
          if (on) { ctx.fillStyle = "rgba(163,151,230,.12)"; ctx.fillRect(x, 0, 2, Hc); } x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.strokeStyle = "#a397e6"; ctx.stroke();
        ctx.setLineDash([5, 5]); ctx.strokeStyle = "rgba(224,106,114,.8)"; ctx.beginPath(); ctx.moveTo(0, 86); ctx.lineTo(W, 86); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "#e07f86"; ctx.font = "13px League Spartan"; ctx.fillText("seuil d'Otsu", W - 90, 80);
        ctx.fillStyle = "#e4ebf4"; ctx.fillText("d = 0,36", 12, 22);
      } else if (type === "bw") {        // profil spectral : notre canal masqué, largeur du spot
        const f = x => { const u = x / W; return 130 - 34 * Math.exp(-(((u - .3) / .1) ** 6)) - 86 * Math.exp(-(((u - .7) / .025) ** 2)) - 3 * Math.sin(x * .9 + t * 6); };
        ctx.fillStyle = "rgba(134,214,232,.08)"; ctx.fillRect(W * .18, 10, W * .24, Hc - 20);
        ctx.fillStyle = "#8e9bb0"; ctx.font = "13px League Spartan"; ctx.fillText("notre canal (retiré)", W * .19, 26);
        ctx.beginPath(); for (let x = 0; x < W; x += 2) x ? ctx.lineTo(x, f(x)) : ctx.moveTo(x, f(x)); ctx.strokeStyle = "#a397e6"; ctx.stroke();
        const a = W * .67, b2 = W * .73, y = 30 + Math.sin(t * 2) * 2;
        ctx.strokeStyle = "#e4ebf4"; ctx.beginPath(); ctx.moveTo(a, y + 6); ctx.lineTo(a, y); ctx.lineTo(b2, y); ctx.lineTo(b2, y + 6); ctx.stroke();
        ctx.fillStyle = "#e4ebf4"; ctx.fillText("largeur", a - 6, y - 6);
      } else {                           // trajectoire du pic en dents de scie, période T
        const T = 150, off = (t * 30) % T;
        ctx.beginPath(); for (let x = 0; x < W; x += 2) { const y = 140 - (((x + off) % T) / T) * 110; const saut = ((x + off) % T) < 2;
          saut ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
        ctx.strokeStyle = "#a397e6"; ctx.stroke();
        const x0 = T - off + (T - off < 20 ? T : 0); ctx.strokeStyle = "#e4ebf4";
        ctx.beginPath(); ctx.moveTo(x0, 158); ctx.lineTo(x0, 152); ctx.lineTo(x0 + T, 152); ctx.lineTo(x0 + T, 158); ctx.stroke();
        ctx.fillStyle = "#e4ebf4"; ctx.font = "13px League Spartan"; ctx.fillText("T", x0 + T / 2 - 3, 146);
      }
    });
  }) };

  /* ───────── 17. moteur de décision (même logique que decision/engine.py) ───────── */
  const TAU = .7, DSTAR = .5, LARGE = .5;
  const ACT = {
    NO_ACTION: "rien à changer", RETIRE_CHANNEL: "retirer le canal brouillé de la suite de saut", HOP_ADAPT_TO_SWEEP: "sauter là où le balayage n'est pas",
    RELAY_VIA_DRONE: "passer par le relais drone (antenne vers le ciel)", SPREAD_LOW_RATE: "étalement de spectre à bas débit",
    TX_IN_GAPS: "émettre dans les silences du pulse", TREAT_AS_SPOT: "pulse étroit : traiter comme un spot", SAFE_ROBUST_MODE: "mode robuste : la prudence d'abord",
  };
  function decide(c, conf, d, bw, drone) {
    let a, chemin, raison;
    if (conf < TAU) { a = "SAFE_ROBUST_MODE"; chemin = ["n0", "e-safe", "safe"]; raison = `confiance ${fr(conf, 2)} < τ = 0,7`; }
    else if (c !== "pulse") {
      a = { none: "NO_ACTION", spot: "RETIRE_CHANNEL", sweep: "HOP_ADAPT_TO_SWEEP", barrage: "SPREAD_LOW_RATE" }[c];
      chemin = ["n0", "e-n1", "n1", "e-" + c, c]; raison = `classe ${c}, confiance ${fr(conf, 2)}`;
    } else if (d <= DSTAR) { a = "TX_IN_GAPS"; chemin = ["n0", "e-n1", "n1", "e-pulse", "pulse", "e-gaps", "gaps"]; raison = `rapport cyclique ${fr(d, 2)} ≤ 0,5`; }
    else { const large = bw >= LARGE; a = large ? "TREAT_AS_BARRAGE" : "TREAT_AS_SPOT";
      chemin = ["n0", "e-n1", "n1", "e-pulse", "pulse", "e-n3", "n3", large ? "e-tbar" : "e-tspot", large ? "tbar" : "tspot"];
      raison = `rapport cyclique ${fr(d, 2)} > 0,5, largeur ${fr(bw, 2)}`; }
    if (a === "SPREAD_LOW_RATE" || a === "TREAT_AS_BARRAGE") { a = drone ? "RELAY_VIA_DRONE" : "SPREAD_LOW_RATE"; raison += drone ? ", drone disponible" : ", pas de drone"; }
    return { a, chemin, raison };
  }
  H.decision = { init() {
    const s = $("#arbre");
    const N = { n0: [480, 30, 230, "p_max ≥ τ ?"], safe: [810, 30, 230, "SAFE_ROBUST_MODE", 1], n1: [480, 145, 170, "classe prédite ?"],
      none: [90, 270, 160, "NO_ACTION", 1], spot: [265, 270, 170, "RETIRE_CHANNEL", 1], sweep: [450, 270, 186, "HOP_ADAPT_TO_SWEEP", 1],
      pulse: [650, 270, 170, "d ≤ d* = 0,5 ?"], barrage: [865, 270, 176, "RELAY / SPREAD", 1],
      gaps: [545, 395, 170, "TX_IN_GAPS", 1], n3: [770, 395, 176, "largeur ≥ 0,5 ?"],
      tspot: [665, 510, 170, "TREAT_AS_SPOT", 1], tbar: [870, 510, 170, "RELAY / SPREAD", 1] };
    const A = [["e-safe", "n0", "safe", "non", 1], ["e-n1", "n0", "n1", "oui"], ["e-none", "n1", "none", "none"], ["e-spot", "n1", "spot", "spot"],
      ["e-sweep", "n1", "sweep", "sweep"], ["e-pulse", "n1", "pulse", "pulse"], ["e-barrage", "n1", "barrage", "barrage"],
      ["e-gaps", "pulse", "gaps", "oui"], ["e-n3", "pulse", "n3", "non"], ["e-tspot", "n3", "tspot", "non"], ["e-tbar", "n3", "tbar", "oui"]];
    const hN = 46;
    A.forEach(([id, a, b, lbl, cote]) => {
      const [x1, y1] = N[a], [x2, y2] = N[b];
      const d = cote ? `M${x1 + N[a][2] / 2} ${y1 + hN / 2} H${x2 - N[b][2] / 2}` : `M${x1} ${y1 + hN} C${x1} ${y1 + hN + 40} ${x2} ${y2 - 40} ${x2} ${y2}`;
      el("path", { d, id }, s);
      const t = el("text", { class: "lbl", x: cote ? (x1 + x2) / 2 : x1 + (x2 - x1) * .62, y: cote ? y1 + hN / 2 - 8 : y2 - 18, "text-anchor": "middle" }, s); t.textContent = lbl;
    });
    Object.entries(N).forEach(([id, [x, y, w, t, fin]]) => {
      const g = el("g", { class: "noeud" + (fin ? " fin" : ""), id: "nd-" + id }, s);
      el("rect", { x: x - w / 2, y, width: w, height: hN, rx: fin ? 23 : 8 }, g);
      const tx = el("text", { x, y: y + hN / 2 + 5, "text-anchor": "middle" }, g); tx.textContent = t;
      if (fin) tx.style.fontFamily = "var(--f-code)", tx.style.fontSize = "13px";
    });
    $("#dec-classe").innerHTML = CLS.map((c, k) => `<button class="puce${k === 2 ? " on" : ""}" data-c="${c}" data-k style="--k:${COUL[c]}">${c}</button>`).join("");
    let classe = "sweep";
    const maj = () => {
      const p = +$("#dec-p").value, d = +$("#dec-d").value, bw = +$("#dec-bw").value, drone = $("#dec-drone").checked;
      $("#dec-pv").textContent = fr(p, 2); $("#dec-dv").textContent = fr(d, 2); $("#dec-bwv").textContent = fr(bw, 2);
      [$("#dec-duty-l"), $("#dec-bw-l")].forEach(e => e.style.opacity = classe === "pulse" ? 1 : .35);
      const r = decide(classe, p, d, bw, drone);
      $$(".noeud, path", s).forEach(e => e.classList.remove("on"));
      r.chemin.forEach(id => (id.startsWith("e-") ? s.querySelector("#" + id) : s.querySelector("#nd-" + id))?.classList.add("on"));
      const lib = drone ? "RELAY_VIA_DRONE" : "SPREAD_LOW_RATE";
      $("#nd-barrage text").textContent = lib; $("#nd-tbar text").textContent = lib;
      $("#dec-action").innerHTML = `<div class="etiq" style="color:var(--violet)">Action</div><div class="mono" style="font-size:21px">${r.a}</div>
        <p style="font-size:18px;margin-top:6px">${ACT[r.a]}</p><p class="petit" style="margin-top:6px">${r.raison}</p>`;
    };
    $$("#dec-classe .puce").forEach(b => b.onclick = () => { classe = b.dataset.c; $$("#dec-classe .puce").forEach(x => x.classList.toggle("on", x === b)); maj(); });
    ["#dec-p", "#dec-d", "#dec-bw", "#dec-drone"].forEach(q => $(q).oninput = maj);
    maj();
  } };

  /* ───────── 18. seuil τ et les 7 erreurs ───────── */
  const TAUX = [[.5, .0044, .0133], [.6, .0089, .0089], [.7, .0267, .0044], [.8, .0444, .0044], [.9, .0978, .0022]];
  const TTXT = ["Peu de mode sûr, mais trois fois plus de mauvaises actions.", "Mieux, mais encore 0,9 % de mauvaises actions.",
    "<b>Compromis retenu</b> : 2,7 % du temps en mode sûr, 0,4 % de mauvaises actions.", "Plus de mode sûr, et pas une erreur de moins.",
    "Presque aucune erreur, mais 10 % du temps en mode lent."];
  const SEPT = [["spot", "barrage", .29, 1], ["pulse", "none", .36, 1], ["pulse", "none", .58, 1], ["pulse", "barrage", .44, 1], ["none", "spot", .64, 1],
    ["none", "spot", .75, 0], ["pulse", "spot", .91, 0]];
  H.seuil = {
    init() {
      const majTau = () => { const k = +$("#tau").value, [t, sf, wr] = TAUX[k];
        $("#tau-v").textContent = fr(t, 1);
        lignes($("#tau-graph"), { x: TAUX.map(r => r[0]), ymin: 0, ymax: .1, yticks: [0, .025, .05, .075, .1], yfmt: v => fr(v * 100, 1) + " %",
          xticks: [.5, .6, .7, .8, .9], xfmt: v => fr(v, 1), xnom: "τ", marque: t, legende: true, h: 280,
          series: [{ nom: "trames en mode sûr", y: TAUX.map(r => r[1]), c: "#86d6e8" }, { nom: "mauvaises actions", y: TAUX.map(r => r[2]), c: "#e07f86" }] });
        $("#tau-txt").innerHTML = TTXT[k]; };
      $("#tau").oninput = majTau; H.seuil.majTau = majTau;
      const s = $("#sept");
      el("rect", { x: 10, y: 150, width: 390, height: 88, rx: 12, fill: "rgba(134,214,232,.06)", stroke: "rgba(134,214,232,.3)" }, s);
      el("rect", { x: 420, y: 150, width: 210, height: 88, rx: 12, fill: "rgba(224,106,114,.06)", stroke: "rgba(224,106,114,.35)" }, s);
      el("text", { x: 24, y: 228, class: "lbl" }, s).textContent = "→ mode sûr : rattrapées (5)";
      el("text", { x: 434, y: 228, class: "lbl" }, s).textContent = "→ mauvaise action (2)";
      $$("text.lbl", s).forEach(t => { t.style.fill = "var(--doux)"; t.style.fontSize = "14px"; t.style.fontFamily = "var(--f-texte)"; });
      let iOk = 0, iKo = 0;
      H.seuil.points = SEPT.map(([v, p, c, ok], k) => {
        const g = el("g", {}, s), x0 = 60 + k * 82, y0 = 60;
        el("circle", { r: 20, fill: "rgba(255,255,255,.04)", stroke: COUL[v], "stroke-width": 2 }, g);
        const t = el("text", { y: 5, "text-anchor": "middle" }, g); t.textContent = fr(c, 2); t.style.fill = "var(--encre)"; t.style.fontSize = "12px"; t.style.fontFamily = "var(--f-code)";
        const tt = el("title", {}, g); tt.textContent = `vrai ${v} → prédit ${p}, confiance ${fr(c, 2)}`;
        const x1 = ok ? 50 + (iOk++) * 74 : 480 + (iKo++) * 90, y1 = 192;
        g.style.transition = `transform 1s ${0.2 + k * .12}s cubic-bezier(.5,0,.2,1)`;
        return { g, a: `translate(${x0}px,${y0}px)`, b: `translate(${x1}px,${y1}px)` };
      });
      el("text", { x: 20, y: 22, class: "lbl" }, s).textContent = "confiance p_max de chaque erreur :";
      $$("text.lbl", s).forEach(t => { t.style.fill = "var(--doux)"; t.style.fontSize = "14px"; });
    },
    entree() {
      H.seuil.majTau();
      H.seuil.points.forEach(p => { p.g.style.transitionDuration = "0s"; p.g.style.transform = p.a; });
      setTimeout(() => H.seuil.points.forEach(p => { p.g.style.transitionDuration = "1s"; p.g.style.transform = p.b; }), 1200);
    },
  };

  /* ───────── 19. cas 3D : chargés seulement à l'affichage (libère le GPU ensuite) ───────── */
  H.cas = {
    init() { $$("#d-cas .onglets .puce").forEach(b => b.onclick = () => {
      $$("#d-cas .onglets .puce").forEach(x => x.classList.toggle("on", x === b)); $("#cas-frame").src = b.dataset.src; }); },
    entree() { const f = $("#cas-frame"); f.src = $("#d-cas .onglets .puce.on").dataset.src; },
    sortie() { setTimeout(() => $("#cas-frame").src = "about:blank", 600); },
  };

  /* ───────── 20. simulation : débit utile ───────── */
  const SIM = { none: [1, .849, .21, .488, .118], robust: [.125, .113, .061, .093, .084], svm: [1, .999, .866, .671, .783], oracle: [1, .999, .867, .724, .804] };
  const STRAT = [["none", "aucune réaction", "#56657c"], ["robust", "toujours robuste", "#34435b"], ["svm", "Chameleon", "#6fb8cb"], ["oracle", "oracle", "#8c83cc"]];
  H.simulation = {
    init() {
      const actifs = new Set(STRAT.map(s => s[0]));
      $("#sim-leg").innerHTML = STRAT.map(([k, n, c]) => `<button class="puce on" data-s="${k}" data-k style="--k:${c};font-size:13px;padding:5px 12px">${n}</button>`).join("");
      const box = $("#sim-graph"), W = 1300, Hh = 250, m = { l: 50, b: 34, t: 10 }, s = svgG(box, W, Hh), b = bulle(box);
      const py = v => Hh - m.b - v * (Hh - m.b - m.t), gw = (W - m.l) / 5;
      [0, .5, 1].forEach(t => { el("line", { x1: m.l, x2: W, y1: py(t), y2: py(t), class: "grillage" }, s);
        el("text", { x: m.l - 8, y: py(t) + 4, "text-anchor": "end" }, s).textContent = fr(t, 1); });
      const rects = [];
      CLS.forEach((c, ci) => {
        el("text", { x: m.l + ci * gw + gw / 2, y: Hh - 10, "text-anchor": "middle" }, s).textContent = c;
        STRAT.forEach(([k, n, col], si) => {
          const x = m.l + ci * gw + 30 + si * ((gw - 60) / 4), w = (gw - 60) / 4 - 8, v = SIM[k][ci];
          const r = el("rect", { x, width: w, rx: 3, y: py(0), height: 0, fill: col }, s);
          r.style.transition = `all .9s ${ci * 90 + si * 50}ms cubic-bezier(.2,.7,.2,1)`;
          r.addEventListener("mouseenter", () => { const sc = box.getBoundingClientRect().width / W / (window.ECHELLE || 1);
            montreBulle(b, `${c} · ${n} : <b>${fr(v, 2)}</b>`, x * sc, py(v) * sc - 40); });
          r.addEventListener("mouseleave", () => b.style.opacity = 0);
          rects.push({ r, k, v });
        });
      });
      H.simulation.trace = () => rects.forEach(({ r, k, v }) => { const vv = actifs.has(k) ? v : 0;
        r.setAttribute("y", py(vv)); r.setAttribute("height", py(0) - py(vv)); });
      H.simulation.zero = () => rects.forEach(({ r }) => { r.setAttribute("y", py(0)); r.setAttribute("height", 0); });
      $$("#sim-leg .puce").forEach(bt => bt.onclick = () => { const k = bt.dataset.s;
        actifs.has(k) ? actifs.delete(k) : actifs.add(k); bt.classList.toggle("on", actifs.has(k)); H.simulation.trace(); });
    },
    entree() { H.simulation.zero(); setTimeout(H.simulation.trace, 500); },
  };
  avecCompteurs("simulation");

  /* ───────── 22. merci ───────── */
  H.merci = { init() { FORMES.montagnes($("#mont-fin"), { vitesse: .08 }); FORMES.parallaxe($("#cameleon-fin"), 10); } };
})();
