/* Formes animées : montagnes spectrales, couches de polygones (blob), cascades temps-fréquence.
   Chaque animation ne tourne que lorsque sa diapo est visible.                              */
window.FORMES = (() => {
  const visible = el => { const v = el.closest("#voile"); if (v) return v.className !== "";
    return el.closest(".diapo")?.classList.contains("active"); };
  const boucle = (el, f) => { let t0 = performance.now();
    const tick = t => { if (visible(el)) f((t - t0) / 1000); requestAnimationFrame(tick); }; requestAnimationFrame(tick); };
  // bruit pseudo-aléatoire lisse (somme de sinus) : pas besoin de bibliothèque
  const onde = (x, s) => Math.sin(x * 1.7 + s) * .5 + Math.sin(x * 3.1 + s * 1.9) * .27 + Math.sin(x * 7.3 + s * .7) * .13 + Math.sin(x * 13.7 + s * 2.3) * .06;

  /* montagnes faites de spectres empilés (lignes de crête), comme une cascade vue de côté */
  function montagnes(cv, o = {}) {
    const N = o.lignes ?? 22, W = cv.width = 1600, H = cv.height = 330, ctx = cv.getContext("2d");
    const pics = Array.from({ length: N }, (_, k) => ({ c: .15 + ((k * 37) % 70) / 100, l: .015 + ((k * 13) % 5) / 200 }));
    boucle(cv, t => {
      ctx.clearRect(0, 0, W, H);
      for (let k = 0; k < N; k++) {
        const p = k / (N - 1), y0 = 40 + p * (H - 40), amp = 26 + 70 * (1 - Math.abs(p - .35) * 1.3);
        const s = k * 1.3 + t * (o.vitesse ?? .12);
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) {
          const u = x / W;
          // plancher de bruit + massif + une raie de brouilleur qui dérive (sweep lent)
          const pic = pics[k], raie = Math.exp(-(((u - ((pic.c + t * .015) % 1)) / pic.l) ** 2));
          const massif = Math.exp(-(((u - .62) / .22) ** 2)) * .8 + Math.exp(-(((u - .18) / .12) ** 2)) * .45;
          const h = amp * (massif * (.65 + .35 * onde(u * 3, s)) + .12 * onde(u * 22, s * 2) + raie * .55 * (1 - p));
          ctx.lineTo(x, y0 - Math.max(0, h));
        }
        ctx.lineTo(W, H); ctx.closePath();
        const g = ctx.createLinearGradient(0, y0 - amp, 0, H);
        g.addColorStop(0, `rgba(7,13,26,${.86 + p * .14})`); g.addColorStop(1, "rgba(4,7,15,1)");
        ctx.fillStyle = g; ctx.fill();
        const a = .1 + .5 * (1 - p) ** 1.4;
        const gs = ctx.createLinearGradient(0, 0, W, 0);
        gs.addColorStop(0, `rgba(146,137,214,${a * .3})`); gs.addColorStop(.5, `rgba(134,214,232,${a})`); gs.addColorStop(1, `rgba(146,137,214,${a * .35})`);
        ctx.strokeStyle = gs; ctx.lineWidth = 1; ctx.stroke();
      }
    });
  }

  /* couches de polygones irréguliers qui respirent (référence : blob en dégradé) */
  function blob(svg, o = {}) {
    const n = o.couches ?? 8, pts = o.sommets ?? 9, ns = "http://www.w3.org/2000/svg";
    svg.setAttribute("viewBox", "-100 -100 200 200");
    const defs = document.createElementNS(ns, "defs");
    defs.innerHTML = `<radialGradient id="${o.id}" cx="45%" cy="55%"><stop offset="0" stop-color="${o.c1 ?? "#9fe6f2"}"/><stop offset="1" stop-color="${o.c2 ?? "#20406e"}"/></radialGradient>`;
    svg.appendChild(defs);
    const couches = Array.from({ length: n }, (_, k) => {
      const p = document.createElementNS(ns, "path");
      p.setAttribute("fill", `url(#${o.id})`); p.setAttribute("opacity", (.1 + .9 * ((k + 1) / n) ** 2) * (o.alpha ?? .5));
      svg.appendChild(p); return p;
    });
    const graines = Array.from({ length: pts }, (_, j) => j * 2.39);
    boucle(svg, t => couches.forEach((p, k) => {
      const r0 = 92 - k * (78 / n), d = [];
      for (let j = 0; j < pts; j++) {
        const a = j / pts * Math.PI * 2 + k * .07, r = r0 * (1 + .13 * Math.sin(t * .35 + graines[j] + k * .4));
        d.push(`${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r * .92).toFixed(1)}`);
      }
      p.setAttribute("d", "M" + d.join("L") + "Z");
    }));
  }

  /* cascade temps-fréquence en direct d'un brouilleur (approximation visuelle, pas le générateur) */
  const lut = (() => { const st = [[4, 8, 18], [13, 35, 64], [31, 90, 122], [87, 184, 207], [191, 239, 255]];
    return v => { v = Math.max(0, Math.min(.999, v)) * (st.length - 1); const k = Math.floor(v), f = v - k;
      return st[k].map((c, j) => c + (st[k + 1][j] - c) * f); }; })();
  function cascade(cv, type) {
    const W = cv.width = 300, H = cv.height = 170, ctx = cv.getContext("2d"), img = ctx.createImageData(1, H);
    ctx.fillStyle = "#040812"; ctx.fillRect(0, 0, W, H);
    let col = 0;
    const sig = [.58, .72];                       // notre signal : bande horizontale
    const colonnes = n => {
      for (let rep = 0; rep < n; rep++) {
        col++;
        ctx.drawImage(cv, -1, 0);
        for (let y = 0; y < H; y++) {
          const f = 1 - y / H;
          let v = .18 + Math.random() * .16;
          if (f > sig[0] && f < sig[1]) v += .28;
          if (type === "spot" && Math.abs(f - .34) < .018) v += .75;
          if (type === "sweep") { const fs = ((col % 90) / 90) * .9 + .05; if (Math.abs(f - fs) < .015) v += .8; }
          if (type === "pulse" && (col % 46) < 17 && f > .06 && f < .94) v += .42;
          if (type === "barrage" && f > .07 && f < .93) v += .4 + Math.random() * .1;
          const [r, g, b] = lut(v);
          img.data.set([r, g, b, 255], y * 4);
        }
        ctx.putImageData(img, W - 1, 0);
      }
    };
    colonnes(W);                                  // image pleine dès l'arrivée
    boucle(cv, () => colonnes(2));
  }

  /* léger parallaxe d'une image vers la souris */
  function parallaxe(el, force = 14) {
    addEventListener("pointermove", e => {
      if (!visible(el)) return;
      const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
      el.style.transform = `translate(${-x * force}px,${-y * force}px) rotate(${x * 1.2}deg)`;
    });
  }

  return { montagnes, blob, cascade, parallaxe, boucle };
})();
