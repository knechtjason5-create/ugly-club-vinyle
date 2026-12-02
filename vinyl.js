// Vinyle géant qui tourne, avec les signatures validées en couleurs fluo.
//
// Principe : le disque et toutes les signatures déjà posées sont fusionnés dans UNE image
// (le « disque composé »). À chaque frame, on ne fait tourner que cette image : les
// signatures tournent donc exactement avec le vinyle.
// Une nouvelle signature apparaît d'abord en surimpression (même rotation, éclat lumineux),
// puis est peinte une fois pour toutes dans le disque composé. Aucun recalcul complet,
// aucune saccade. Chaque signature a une place fixe qui ne bouge plus jamais.
(function () {
  const TAU = Math.PI * 2;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));

  // Géométrie, en fraction du rayon du disque (mesurée sur le modèle vierge)
  const LABEL = 0.31;     // rayon de l'étiquette noire
  const RING_IN = 0.335;  // début de la zone signable
  const RING_OUT = 0.975; // fin de la zone signable (avant le bord)
  const ITEM = 0.19;      // côté d'un dessin
  const NAME_H = 0.045;   // hauteur du prénom
  const APPEAR = 1.6;     // durée de l'apparition (s)

  const discImg = new Image();
  discImg.src = "vinyle-vierge.webp";

  // Version « néon » d'un dessin : halo flouté de ses propres couleurs + trait renforcé.
  function neon(img) {
    const S = 320, P = 40;
    const c = document.createElement("canvas");
    c.width = c.height = S + P * 2;
    const g = c.getContext("2d");
    if ("filter" in g) {
      g.filter = "blur(14px)"; g.drawImage(img, P, P, S, S);
      g.filter = "blur(5px)"; g.drawImage(img, P, P, S, S);
      g.filter = "none";
    } else {
      g.shadowColor = "rgba(255,255,255,0.9)"; g.shadowBlur = 16;
      g.drawImage(img, P, P, S, S); g.shadowBlur = 0;
    }
    g.globalCompositeOperation = "lighter";
    g.drawImage(img, P, P, S, S);
    g.globalCompositeOperation = "source-over";
    g.drawImage(img, P, P, S, S);
    return c;
  }

  // Place fixe de la i-ème signature (ne dépend que de i).
  function slot(i) {
    let f = 0, b = 0.5, n = i + 1; // suite de van der Corput : répartit les rayons
    while (n) { if (n & 1) f += b; n >>= 1; b /= 2; }
    const half = ITEM / 2;
    const rMin = RING_IN + half * 0.9;
    const rMax = RING_OUT - half * 1.15 - NAME_H;
    return { r: Math.sqrt(rMin * rMin + f * (rMax * rMax - rMin * rMin)), a: i * GOLDEN };
  }

  class VinylRenderer {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.secondsPerTurn = opts.secondsPerTurn || 16;
      this.background = opts.background || "#000";
      this.showNames = opts.showNames !== false;
      this.angle = 0;
      this.order = [];          // ids dans l'ordre d'arrivée
      this.items = new Map();   // id -> {img, glow, name, index, born, baked}
      this.scene = null;        // décor (photo de salle) : {img, cx, cy, r} en pixels de la photo
      this.composite = document.createElement("canvas");
      this.compSize = 0;
      this.needsRebuild = true;
      this.last = performance.now();
      this.resize = this.resize.bind(this);
      window.addEventListener("resize", this.resize);
      discImg.addEventListener("load", () => { this.needsRebuild = true; });
      this.resize();
      requestAnimationFrame((t) => this.frame(t));
    }

    // Active ou retire le décor « salle » : le vinyle prend la place de celui de la photo.
    setScene(scene) {
      this.scene = scene || null;
      if (this.scene && !this.scene.img.complete) this.scene.img.addEventListener("load", () => this.resize(), { once: true });
      this.resize();
      this.needsRebuild = true;
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return; // écran masqué : on garde la taille précédente
      this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
      this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const W = this.canvas.width, H = this.canvas.height;
      const sc = this.scene;
      if (sc && sc.img.naturalWidth) {
        // photo en « cover » : remplit l'écran sans déformation
        const iw = sc.img.naturalWidth, ih = sc.img.naturalHeight;
        const k = Math.max(W / iw, H / ih);
        this.bg = { x: (W - iw * k) / 2, y: (H - ih * k) / 2, w: iw * k, h: ih * k };
        this.cx = this.bg.x + sc.cx * k;
        this.cy = this.bg.y + sc.cy * k;
        this.R = sc.r * k;
      } else {
        this.bg = null;
        this.cx = W / 2; this.cy = H / 2;
        this.R = Math.min(W, H) * 0.48;
      }
      const size = Math.min(2400, Math.round(this.R * 2));
      if (size !== this.compSize) { this.compSize = size; this.needsRebuild = true; }
    }

    // list: [{id, name, img}] dans l'ordre d'arrivée (les validés)
    setSignatures(list) {
      const ids = list.map((s) => s.id);
      const removed = this.order.some((id) => !ids.includes(id));
      // Une signature retirée par la modération : on reconstruit le disque une fois
      // (les autres gardent leur numéro de place, donc ne bougent pas).
      if (removed) {
        for (const id of this.order) if (!ids.includes(id)) this.items.delete(id);
        this.needsRebuild = true;
      }
      // Premier chargement : les signatures déjà validées sont posées directement, sans animation.
      const instant = !this.loadedOnce;
      this.loadedOnce = true;
      list.forEach((s) => {
        if (!this.items.has(s.id)) {
          this.items.set(s.id, {
            img: s.img, glow: null, name: s.name || "", index: this.nextIndex(),
            born: instant ? -1e9 : null, baked: false,
          });
        }
      });
      this.order = ids;
    }

    nextIndex() {
      let max = -1;
      for (const it of this.items.values()) max = Math.max(max, it.index);
      return max + 1;
    }

    ready(it) { return it.img && it.img.complete && it.img.naturalWidth > 0; }

    // Peint une signature dans un contexte dont l'origine est le centre du disque (unité = R).
    paint(g, it, R, scale, alpha) {
      if (!it.glow) it.glow = neon(it.img);
      const { r, a } = slot(it.index);
      const size = ITEM * R, pad = size * (40 / 320);
      g.save();
      // découpe : seulement l'anneau des sillons
      g.beginPath();
      g.arc(0, 0, RING_OUT * R, 0, TAU);
      g.arc(0, 0, LABEL * R, 0, TAU, true);
      g.clip();
      g.rotate(a);
      g.translate(r * R, 0);
      g.rotate(Math.PI / 2); // le haut du dessin pointe vers le bord du disque
      g.scale(scale, scale);
      g.globalAlpha = alpha;
      g.drawImage(it.glow, -size / 2 - pad, -size / 2 - pad, size + pad * 2, size + pad * 2);
      if (this.showNames && !this.scene && it.name) {
        g.font = `800 ${Math.max(8, NAME_H * R)}px "Archivo", Arial, sans-serif`;
        g.textAlign = "center"; g.textBaseline = "top";
        g.shadowColor = "rgba(140,255,255,0.95)"; g.shadowBlur = size * 0.08;
        g.fillStyle = "#eaffff";
        g.fillText(it.name, 0, size * 0.5);
      }
      g.restore();
    }

    rebuild() {
      const S = this.compSize, R = S / 2;
      const c = this.composite;
      c.width = c.height = S;
      const g = c.getContext("2d");
      g.clearRect(0, 0, S, S);
      g.translate(R, R);
      if (discImg.complete && discImg.naturalWidth) g.drawImage(discImg, -R, -R, S, S);
      else { g.fillStyle = "#0d4f9c"; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); }
      for (const id of this.order) {
        const it = this.items.get(id);
        if (!it || !this.ready(it)) continue;
        if (it.born === null) continue; // pas encore apparue : elle passera par l'animation
        this.paint(g, it, R, 1, 1);
        it.baked = true;
      }
      this.needsRebuild = false;
    }

    bake(it) {
      const R = this.compSize / 2;
      const g = this.composite.getContext("2d");
      g.save(); g.setTransform(1, 0, 0, 1, R, R);
      this.paint(g, it, R, 1, 1);
      g.restore();
      it.baked = true;
    }

    snapshot() { return this.canvas.toDataURL("image/png"); }

    frame(now) {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.angle = (this.angle + (TAU / this.secondsPerTurn) * dt) % TAU;

      if (this.needsRebuild) this.rebuild();

      // Nouvelles signatures : on déclenche l'apparition quand l'image est prête.
      const appearing = [];
      for (const id of this.order) {
        const it = this.items.get(id);
        if (!it || it.baked || !this.ready(it)) continue;
        if (it.born === null) it.born = now;
        const age = (now - it.born) / 1000;
        if (age >= APPEAR) this.bake(it); else appearing.push([it, age]);
      }
      this.draw(appearing);
      requestAnimationFrame((t) => this.frame(t));
    }

    draw(appearing) {
      const { ctx, canvas } = this;
      const W = canvas.width, H = canvas.height, R = this.R;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = this.background;
      ctx.fillRect(0, 0, W, H);
      if (this.scene && this.bg) {
        ctx.drawImage(this.scene.img, this.bg.x, this.bg.y, this.bg.w, this.bg.h);
        // légère ombre portée sur le mur
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = R * 0.12; ctx.shadowOffsetY = R * 0.04;
        ctx.fillStyle = "#0a2a52";
        ctx.beginPath(); ctx.arc(this.cx, this.cy, R * 0.995, 0, TAU); ctx.fill();
        ctx.restore();
      }
      if (!this.composite.width || !this.composite.height) return;
      ctx.translate(this.cx, this.cy);
      ctx.rotate(this.angle);
      ctx.drawImage(this.composite, -R, -R, R * 2, R * 2);
      for (const [it, age] of appearing) {
        const t = age / APPEAR;
        const scale = 0.6 + 0.4 * easeOutBack(Math.min(1, t * 1.6));
        const alpha = Math.min(1, t * 2.2);
        // éclat
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        this.paint(ctx, it, R, scale * 1.25, 0.5 * (1 - t));
        ctx.restore();
        this.paint(ctx, it, R, scale, alpha);
      }
    }
  }

  function easeOutBack(t) {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  window.VinylRenderer = VinylRenderer;
})();
