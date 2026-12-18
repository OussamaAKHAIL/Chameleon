/* Moteur de la soutenance : échelle, navigation, transitions, apparitions, chrono.
   Clavier : → Espace PageDown = suivant · ← PageUp = précédent · Début / Fin
             F = plein écran · T = chronomètre · C = traînée du curseur on/off            */
(() => {
  const W = 1600, H = 900;
  const scene = document.getElementById("scene");
  const diapos = [...document.querySelectorAll(".diapo")];
  const voile = document.getElementById("voile");
  const ligne = document.getElementById("ligne-scan");
  const progres = document.getElementById("progres");
  const orateur = document.getElementById("orateur");
  const chrono = document.getElementById("chrono");
  const HOOKS = (window.DIAPOS = window.DIAPOS || {});
  let i = -1, occupe = false, t0 = null;

  /* échelle : la scène 1600×900 tient toujours dans la fenêtre */
  const ajuste = () => {
    const s = Math.min(innerWidth / W, innerHeight / H);
    scene.style.transform = `translate(-50%,-50%) scale(${s})`;
    window.ECHELLE = s;
  };
  addEventListener("resize", ajuste); ajuste();

  /* première lettre des titres en pixel */
  document.querySelectorAll("[data-px]").forEach(el => {
    const t = el.textContent.trim();
    el.innerHTML = `<span class="px">${t[0]}</span>${t.slice(1)}`;
  });

  /* délais d'apparition : ordre du document, ou data-d (ms) */
  diapos.forEach(d => d.querySelectorAll(".r").forEach((el, k) => {
    el.style.setProperty("--d", (el.dataset.d ?? 120 + k * 95) + "ms");
  }));

  /* barre de progression, colorée par orateur */
  diapos.forEach(() => progres.appendChild(document.createElement("span")));

  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  function montre(n, sens) {
    const ancien = diapos[i], nouveau = diapos[n];
    if (ancien) {
      ancien.classList.remove("active", "vue", "monte", "scan");
      ancien.classList.add("sortie");
      setTimeout(() => ancien.classList.remove("sortie"), 560);
      HOOKS[ancien.dataset.id]?.sortie?.(ancien);
    }
    i = n;
    const trans = sens < 0 ? "monte" : (nouveau.dataset.trans === "scan" ? "scan" : "monte");
    nouveau.classList.add("active", trans);
    if (trans === "scan") { ligne.classList.remove("go"); void ligne.offsetWidth; ligne.classList.add("go"); }
    requestAnimationFrame(() => requestAnimationFrame(() => nouveau.classList.add("vue")));
    if (!nouveau.dataset.init) { nouveau.dataset.init = 1; HOOKS[nouveau.dataset.id]?.init?.(nouveau); }
    HOOKS[nouveau.dataset.id]?.entree?.(nouveau);

    // habillage
    document.getElementById("num").textContent = String(n + 1).padStart(2, "0");
    document.getElementById("total").textContent = String(diapos.length).padStart(2, "0");
    const qui = nouveau.dataset.orateur || "";
    orateur.className = "cadre" + (qui.startsWith("Anass") ? " anass" : "");
    orateur.querySelector("span").textContent = qui;
    orateur.querySelector("em").textContent = nouveau.dataset.partie || "";
    [...progres.children].forEach((s, k) => {
      s.classList.toggle("fait", k <= n);
      s.classList.toggle("anass", (diapos[k].dataset.orateur || "").startsWith("Anass"));
    });
    document.body.dataset.diapo = nouveau.dataset.id;
    history.replaceState(null, "", "#" + (n + 1));
  }

  function va(n, x, y) {
    n = Math.max(0, Math.min(diapos.length - 1, n));
    if (n === i || occupe) return;
    const sens = n > i ? 1 : -1;
    const d = diapos[n];
    if (sens > 0 && d.dataset.trans === "rideau" && i >= 0) {
      // changement de partie : un rideau s'ouvre depuis le point cliqué (ou le centre), carton de l'orateur
      occupe = true;
      voile.style.setProperty("--vx", (x ?? innerWidth / 2) + "px");
      voile.style.setProperty("--vy", (y ?? innerHeight / 2) + "px");
      voile.querySelector("small").textContent = d.dataset.partie || "";
      const c = d.dataset.carton || "";
      voile.querySelector("h2").innerHTML = `<span class="px">${c[0] || ""}</span>${c.slice(1)}`;
      voile.querySelector("p").textContent = d.dataset.orateur || "";
      const a = d.classList.contains("anass") ? " anass" : "";
      voile.className = "in" + a;
      setTimeout(() => montre(n, sens), 640);
      setTimeout(() => { voile.className = "out" + a; }, 1500);
      setTimeout(() => { voile.className = ""; occupe = false; }, 2250);
    } else montre(n, sens);
  }

  /* fragments : un appui révèle le suivant avant de changer de diapo */
  function suivant() {
    const f = diapos[i].querySelector(".frag:not(.on)");
    if (f) { f.classList.add("on"); HOOKS[diapos[i].dataset.id]?.frag?.(f); return; }
    va(i + 1);
  }
  function precedent() {
    const fs = diapos[i].querySelectorAll(".frag.on");
    if (fs.length) { fs[fs.length - 1].classList.remove("on"); return; }
    va(i - 1);
  }
  window.DECK = { va, suivant, precedent, courant: () => i };

  addEventListener("keydown", e => {
    if (e.target.matches("input,textarea")) { if (!["ArrowRight", "ArrowLeft", "PageDown", "PageUp"].includes(e.key)) return; e.target.blur(); }
    const k = e.key;
    if (["ArrowRight", "PageDown", " ", "Enter"].includes(k)) { e.preventDefault(); suivant(); }
    else if (["ArrowLeft", "PageUp", "Backspace"].includes(k)) { e.preventDefault(); precedent(); }
    else if (k === "Home") va(0);
    else if (k === "End") va(diapos.length - 1);
    else if (k === "f" || k === "F") document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    else if (k === "t" || k === "T") { chrono.classList.toggle("on"); if (!t0) t0 = Date.now(); }
    else if (k === "r" || k === "R") t0 = Date.now();
  });
  document.getElementById("prec").onclick = precedent;
  document.getElementById("suiv").onclick = suivant;

  /* glissement tactile */
  let tx = null;
  addEventListener("touchstart", e => tx = e.touches[0].clientX, { passive: true });
  addEventListener("touchend", e => {
    if (tx === null) return; const dx = e.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) > 60) dx < 0 ? suivant() : precedent();
  });

  /* une iframe garde le clavier : on le rend à la présentation quand la souris en sort */
  document.querySelectorAll("iframe").forEach(f => f.addEventListener("mouseleave", () => {
    f.blur(); document.getElementById("suiv").focus({ preventScroll: true }); document.getElementById("suiv").blur();
  }));

  /* chronomètre : temps écoulé et retard sur le plan (data-t = début prévu, en s) */
  setInterval(() => {
    if (!t0 || i < 0) return;
    const s = (Date.now() - t0) / 1000;
    let prevu = 0; for (let k = 0; k <= i; k++) if (diapos[k].dataset.t) prevu = +diapos[k].dataset.t;
    let fin = 1200; for (let k = i + 1; k < diapos.length; k++) if (diapos[k].dataset.t) { fin = +diapos[k].dataset.t; break; }
    chrono.textContent = `${fmt(s)}  ·  partie ${fmt(prevu)}–${fmt(fin)}`;
    chrono.classList.toggle("retard", s > fin);
  }, 500);

  addEventListener("hashchange", () => { const n = parseInt(location.hash.slice(1)) - 1; if (Number.isFinite(n) && n !== i) va(n); });
  const depart = parseInt(location.hash.slice(1)) - 1;
  addEventListener("load", () => va(Number.isFinite(depart) ? depart : 0));
})();
