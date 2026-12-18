/* Traînée fluide légère derrière le curseur (fluide de Stam sur GPU, WebGL2).
   Volontairement discrète : couleurs ternes, dissipation rapide, peu de tourbillons.
   Touche C : activer / désactiver.                                              */
(() => {
  const R = {               // réglages
    SIM: 112, DYE: 640,     // résolutions (vitesse, encre)
    DISS_ENCRE: 2.4,        // l'encre s'efface vite
    DISS_VITESSE: 1.6,
    PRESSION: 0.8, ITER: 18,
    TOURB: 6,               // tourbillons (faible = calme)
    RAYON: 0.16, FORCE: 3200,
    INTENSITE: 0.16,        // luminosité de l'encre (0.1 = très discret)
    COULEURS: [[0.53, 0.84, 0.91], [0.57, 0.54, 0.84], [0.42, 0.62, 0.86]],
  };
  const canvas = document.getElementById("fluide");
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) { canvas.remove(); return; }
  let actif = true;

  const VS = `#version 300 es
  precision highp float; in vec2 aPos; out vec2 vUv, vL, vR, vT, vB; uniform vec2 texel;
  void main(){ vUv=aPos*.5+.5; vL=vUv-vec2(texel.x,0.); vR=vUv+vec2(texel.x,0.); vT=vUv+vec2(0.,texel.y); vB=vUv-vec2(0.,texel.y);
    gl_Position=vec4(aPos,0.,1.); }`;
  const FS = body => `#version 300 es
  precision highp float; precision highp sampler2D;
  in vec2 vUv, vL, vR, vT, vB; out vec4 o; ${body}`;
  const SH = {
    splat: FS(`uniform sampler2D uT; uniform float aspect, radius; uniform vec3 color; uniform vec2 point;
      void main(){ vec2 p=vUv-point; p.x*=aspect; vec3 s=exp(-dot(p,p)/radius)*color; o=vec4(texture(uT,vUv).xyz+s,1.); }`),
    advect: FS(`uniform sampler2D uV, uS; uniform vec2 vtexel; uniform float dt, diss;
      void main(){ vec2 c=vUv-dt*texture(uV,vUv).xy*vtexel; o=texture(uS,c)/(1.+diss*dt); }`),
    div: FS(`uniform sampler2D uV;
      void main(){ float L=texture(uV,vL).x, R=texture(uV,vR).x, T=texture(uV,vT).y, B=texture(uV,vB).y;
        vec2 C=texture(uV,vUv).xy; if(vL.x<0.)L=-C.x; if(vR.x>1.)R=-C.x; if(vT.y>1.)T=-C.y; if(vB.y<0.)B=-C.y;
        o=vec4(.5*(R-L+T-B),0.,0.,1.); }`),
    curl: FS(`uniform sampler2D uV;
      void main(){ float L=texture(uV,vL).y, R=texture(uV,vR).y, T=texture(uV,vT).x, B=texture(uV,vB).x; o=vec4(.5*(R-L-T+B),0.,0.,1.); }`),
    vort: FS(`uniform sampler2D uV, uC; uniform float curl, dt;
      void main(){ float L=texture(uC,vL).x, R=texture(uC,vR).x, T=texture(uC,vT).x, B=texture(uC,vB).x, C=texture(uC,vUv).x;
        vec2 f=.5*vec2(abs(T)-abs(B),abs(R)-abs(L)); f/=length(f)+1e-4; f*=curl*C; f.y*=-1.;
        o=vec4(texture(uV,vUv).xy+f*dt,0.,1.); }`),
    press: FS(`uniform sampler2D uP, uD;
      void main(){ float L=texture(uP,vL).x, R=texture(uP,vR).x, T=texture(uP,vT).x, B=texture(uP,vB).x;
        o=vec4((L+R+B+T-texture(uD,vUv).x)*.25,0.,0.,1.); }`),
    grad: FS(`uniform sampler2D uP, uV;
      void main(){ float L=texture(uP,vL).x, R=texture(uP,vR).x, T=texture(uP,vT).x, B=texture(uP,vB).x;
        o=vec4(texture(uV,vUv).xy-vec2(R-L,T-B),0.,1.); }`),
    clear: FS(`uniform sampler2D uT; uniform float v; void main(){ o=v*texture(uT,vUv); }`),
    show: FS(`uniform sampler2D uT;
      void main(){ vec3 c=texture(uT,vUv).rgb; c=c/(1.+c); float a=max(c.r,max(c.g,c.b)); o=vec4(c,a); }`),
  };

  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s); return s; };
  const vs = compile(gl.VERTEX_SHADER, VS);
  const P = {};
  for (const [k, src] of Object.entries(SH)) {
    const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, src));
    gl.bindAttribLocation(p, 0, "aPos"); gl.linkProgram(p);
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let j = 0; j < n; j++) { const name = gl.getActiveUniform(p, j).name; u[name] = gl.getUniformLocation(p, name); }
    P[k] = { p, u };
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(0);

  const fbo = (w, h) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, f, w, h, tx: [1 / w, 1 / h], lie(id) { gl.activeTexture(gl.TEXTURE0 + id); gl.bindTexture(gl.TEXTURE_2D, t); return id; } };
  };
  const double = (w, h) => { let a = fbo(w, h), b = fbo(w, h);
    return { get lu() { return a; }, get ecrit() { return b; }, echange() { [a, b] = [b, a]; }, w, h, tx: a.tx }; };
  const taille = r => { const asp = gl.drawingBufferWidth / gl.drawingBufferHeight;
    const min = Math.round(r), max = Math.round(r * Math.max(asp, 1 / asp));
    return asp > 1 ? [max, min] : [min, max]; };

  let vel, encre, pres, div, curl;
  const init = () => {
    const [sw, sh] = taille(R.SIM), [dw, dh] = taille(R.DYE);
    vel = double(sw, sh); encre = double(dw, dh); pres = double(sw, sh); div = fbo(sw, sh); curl = fbo(sw, sh);
  };
  const dimensionne = () => {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.floor(canvas.clientWidth * dpr), h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; init(); }
  };
  const dessine = (cible) => {
    if (cible) { gl.viewport(0, 0, cible.w, cible.h); gl.bindFramebuffer(gl.FRAMEBUFFER, cible.f); }
    else { gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  };
  const use = (k, texel) => { gl.useProgram(P[k].p); if (texel && P[k].u.texel) gl.uniform2f(P[k].u.texel, ...texel); return P[k].u; };

  function splat(x, y, dx, dy, c) {
    const asp = canvas.width / canvas.height;
    let u = use("splat", vel.tx);
    gl.uniform1i(u.uT, vel.lu.lie(0)); gl.uniform1f(u.aspect, asp); gl.uniform2f(u.point, x, y);
    gl.uniform3f(u.color, dx, dy, 0); gl.uniform1f(u.radius, R.RAYON / 100 * (asp > 1 ? asp : 1));
    dessine(vel.ecrit); vel.echange();
    gl.uniform1i(u.uT, encre.lu.lie(0)); gl.uniform3f(u.color, ...c); dessine(encre.ecrit); encre.echange();
  }

  function pas(dt) {
    gl.disable(gl.BLEND);
    let u = use("curl", vel.tx); gl.uniform1i(u.uV, vel.lu.lie(0)); dessine(curl);
    u = use("vort", vel.tx); gl.uniform1i(u.uV, vel.lu.lie(0)); gl.uniform1i(u.uC, curl.lie(1));
    gl.uniform1f(u.curl, R.TOURB); gl.uniform1f(u.dt, dt); dessine(vel.ecrit); vel.echange();
    u = use("div", vel.tx); gl.uniform1i(u.uV, vel.lu.lie(0)); dessine(div);
    u = use("clear", vel.tx); gl.uniform1i(u.uT, pres.lu.lie(0)); gl.uniform1f(u.v, R.PRESSION); dessine(pres.ecrit); pres.echange();
    u = use("press", vel.tx); gl.uniform1i(u.uD, div.lie(0));
    for (let k = 0; k < R.ITER; k++) { gl.uniform1i(u.uP, pres.lu.lie(1)); dessine(pres.ecrit); pres.echange(); }
    u = use("grad", vel.tx); gl.uniform1i(u.uP, pres.lu.lie(0)); gl.uniform1i(u.uV, vel.lu.lie(1)); dessine(vel.ecrit); vel.echange();
    u = use("advect", vel.tx); gl.uniform2f(u.vtexel, ...vel.tx); gl.uniform1i(u.uV, vel.lu.lie(0)); gl.uniform1i(u.uS, vel.lu.lie(0));
    gl.uniform1f(u.dt, dt); gl.uniform1f(u.diss, R.DISS_VITESSE); dessine(vel.ecrit); vel.echange();
    u = use("advect", encre.tx); gl.uniform2f(u.vtexel, ...vel.tx); gl.uniform1i(u.uV, vel.lu.lie(0)); gl.uniform1i(u.uS, encre.lu.lie(1));
    gl.uniform1f(u.diss, R.DISS_ENCRE); dessine(encre.ecrit); encre.echange();
  }

  /* pointeur : position en coordonnées de texture, couleur qui glisse lentement entre trois teintes */
  const ptr = { x: 0, y: 0, dx: 0, dy: 0, bouge: false, pret: false };
  let teinte = 0;
  const couleur = () => {
    teinte = (teinte + 0.004) % R.COULEURS.length;
    const a = R.COULEURS[Math.floor(teinte)], b = R.COULEURS[(Math.floor(teinte) + 1) % R.COULEURS.length], f = teinte % 1;
    return a.map((v, k) => (v * (1 - f) + b[k] * f) * R.INTENSITE);
  };
  addEventListener("pointermove", e => {
    const x = e.clientX / innerWidth, y = 1 - e.clientY / innerHeight;
    if (ptr.pret) { ptr.dx += (x - ptr.x); ptr.dy += (y - ptr.y); ptr.bouge = true; }
    ptr.x = x; ptr.y = y; ptr.pret = true;
  });
  addEventListener("keydown", e => {
    if ((e.key === "c" || e.key === "C") && !e.target.matches("input")) { actif = !actif; canvas.style.display = actif ? "" : "none"; }
  });

  let avant = performance.now();
  function boucle(t) {
    const dt = Math.min((t - avant) / 1000, 1 / 60); avant = t;
    if (actif && !document.hidden) {
      dimensionne();
      if (ptr.bouge) {
        const asp = canvas.width / canvas.height;
        splat(ptr.x, ptr.y, ptr.dx * R.FORCE * (asp < 1 ? asp : 1), ptr.dy * R.FORCE, couleur());
        ptr.dx = ptr.dy = 0; ptr.bouge = false;
      }
      pas(dt);
      const u = use("show"); gl.uniform1i(u.uT, encre.lu.lie(0)); dessine(null);
    }
    requestAnimationFrame(boucle);
  }
  dimensionne(); requestAnimationFrame(boucle);
})();
