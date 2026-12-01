// Connexion à la base Supabase (clé publique : les règles d'accès sont gérées côté base).
window.UGLY_CONFIG = {
  url: "https://myfyhmjnrahzjhbeuazs.supabase.co",
  key: "sb_publishable_Vl2P50PJuIuls9L_XFuMsQ_JGZC1WFQ",
};

window.uglyDb = window.supabase.createClient(window.UGLY_CONFIG.url, window.UGLY_CONFIG.key, {
  auth: { persistSession: false },
});

// Cache des images déjà téléchargées
window.uglyImages = new Map();
window.loadDrawing = function (id, dataUrl) {
  if (window.uglyImages.has(id)) return window.uglyImages.get(id);
  const img = new Image();
  if (typeof dataUrl === "string" && dataUrl.startsWith("data:image/png;base64,")) img.src = dataUrl;
  window.uglyImages.set(id, img);
  return img;
};
