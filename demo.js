// Mode démo : génère des signatures et petits dessins fictifs (jamais enregistrés en base),
// pour montrer le rendu du vinyle quand personne n'a encore signé.
(function () {
  const COLS = ["#eaff00", "#ff2bd6", "#39ff6a", "#22f3ff", "#ffffff"];
  const NAMES = ["Léa", "Hugo", "Inès", "Max", "Sarah", "Yanis", "Chloé", "Tom", "Nina", "Adam", "Jade", "Lucas",
    "Camille", "Rayan", "Manon", "Noah", "Zoé", "Enzo", "Lina", "Théo", "Emma", "Sami", "Louise", "Malik", "Alice",
    "Nathan", "Rose", "Ilyes", "Clara", "Jules", "Maëlys", "Sacha", "Anaïs", "Kenzo", "Julie", "Mehdi", "Lou", "Paul",
    "Eva", "Bilal", "Agathe", "Victor", "Romane", "Liam", "Margaux", "Ethan", "Salomé", "Axel", "Lisa", "Océane",
    "Gabriel", "Mila", "Arthur", "Leïla", "Tim", "Elsa", "Marius", "Nour", "Raphaël", "Lilou"];
  const WORDS = ["UGLY", "love", "Teddy", "merci", "22.01", "Paris"];

  function rng(seed) {
    let a = seed | 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const shapes = {
    heart(g) {
      g.beginPath();
      for (let i = 0; i <= 80; i++) {
        const t = (i / 80) * Math.PI * 2;
        const x = 16 * Math.pow(Math.sin(t), 3);
        const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const px = 160 + x * 8, py = 150 - y * 8;
        i ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.stroke();
    },
    bear(g) {
      const c = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); };
      c(160, 180, 78); c(95, 95, 30); c(225, 95, 30);
      g.beginPath(); g.arc(130, 165, 6, 0, Math.PI * 2); g.arc(190, 165, 6, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(160, 200, 30, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    },
    star(g) { // étoile à 5 branches classique (contour, pas de pentagramme)
      g.beginPath();
      for (let i = 0; i <= 10; i++) {
        const r = i % 2 ? 50 : 120, a = -Math.PI / 2 + (i * Math.PI) / 5;
        const x = 160 + r * Math.cos(a), y = 170 + r * Math.sin(a);
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath(); g.stroke();
    },
    smile(g) {
      g.beginPath(); g.arc(160, 160, 105, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(122, 130, 9, 0, Math.PI * 2); g.arc(198, 130, 9, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(160, 165, 60, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    },
    note(g) {
      g.beginPath(); g.ellipse(105, 228, 34, 26, -0.4, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(225, 198, 34, 26, -0.4, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(136, 222); g.lineTo(136, 70); g.lineTo(256, 40); g.lineTo(256, 192); g.stroke();
    },
    signature(g, r) {
      const base = 165 + (r() - 0.5) * 40, amp = 35 + r() * 35, ph = r() * 6;
      g.beginPath();
      for (let i = 0; i < 70; i++) {
        const x = 30 + i * 3.8;
        const y = base + Math.sin(i / 3.2 + ph) * amp * (i < 45 ? 1 : 0.5);
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
      g.beginPath(); g.moveTo(40, base + 80); g.lineTo(290, base + 60); g.stroke();
    },
  };

  function drawing(i) {
    const r = rng(1000 + i * 7919);
    const c = document.createElement("canvas");
    c.width = c.height = 320;
    const g = c.getContext("2d");
    const col = COLS[Math.floor(r() * COLS.length)];
    g.strokeStyle = col; g.fillStyle = col;
    g.lineWidth = [12, 16, 20][Math.floor(r() * 3)];
    g.lineCap = "round"; g.lineJoin = "round";
    if (i % 6 === 2) {
      const w = WORDS[Math.floor(r() * WORDS.length)];
      g.font = `900 ${w.length <= 4 ? 120 : 86}px "Archivo Black", Arial, sans-serif`;
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(w, 160, 165);
    } else {
      const keys = ["heart", "bear", "star", "smile", "note", "signature", "signature", "signature"];
      shapes[keys[Math.floor(r() * keys.length)]](g, r);
    }
    const img = new Image();
    img.src = c.toDataURL("image/png");
    return img;
  }

  const cache = new Map();
  function item(i) {
    if (!cache.has(i)) cache.set(i, { id: "demo-" + i, name: NAMES[i % NAMES.length], img: drawing(i) });
    return cache.get(i);
  }

  // Démo vivante : les dessins arrivent un par un, comme de vrais invités.
  // ~1 toutes les 1,5 s pendant 45 s (30 dessins), puis 1 toutes les 4 s, jusqu'à 120.
  const FAST = 1500, FAST_N = 30, SLOW = 4000, MAX = 120;
  let startedAt = null;
  window.uglyDemo = {
    list(active) {
      if (!active) { startedAt = null; return []; }
      if (startedAt === null) startedAt = performance.now();
      const t = performance.now() - startedAt;
      const fastEnd = FAST * FAST_N;
      let n = t < fastEnd ? 1 + Math.floor(t / FAST) : FAST_N + Math.floor((t - fastEnd) / SLOW);
      n = Math.min(MAX, n);
      const out = [];
      for (let i = 0; i < n; i++) out.push(item(i));
      return out;
    },
  };
})();
