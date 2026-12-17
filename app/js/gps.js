/* Prise de position : on écoute le GPS quelques secondes et on garde la mesure la plus précise. */

const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const estIOS = () => IOS;

/**
 * @param {object} o
 * @param {(p: {lat, lng, acc}) => void} [o.onProgres] appelée à chaque amélioration
 * @param {number} [o.minimum] durée d'écoute minimale (ms) avant de pouvoir s'arrêter
 * @param {number} [o.maximum] durée d'écoute maximale (ms)
 * @param {number} [o.cible] précision (m) suffisante pour s'arrêter après `minimum`
 * @returns {Promise<{lat: number, lng: number, acc: number, t: number}>}
 */
export function localiser({ onProgres, minimum = 4000, maximum = 15000, cible = 10 } = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) { reject({ code: 0 }); return; }
    const debut = Date.now();
    let meilleure = null, erreur = null, fini = false, id = null;
    const fin = () => {
      if (fini) return;
      fini = true;
      clearTimeout(tMin); clearTimeout(tMax);
      if (id != null) navigator.geolocation.clearWatch(id);
      if (meilleure) resolve(meilleure); else reject(erreur || { code: 3 });
    };
    const assez = () => meilleure && meilleure.acc <= cible && Date.now() - debut >= minimum;
    const tMin = setTimeout(() => { if (assez()) fin(); }, minimum);
    const tMax = setTimeout(fin, maximum);
    id = navigator.geolocation.watchPosition((p) => {
      if (p.timestamp && p.timestamp < debut - 5000) return; // vieille position en cache
      const c = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.max(1, Math.round(p.coords.accuracy || 0)), t: Date.now() };
      if (!meilleure || c.acc <= meilleure.acc) meilleure = c;
      if (onProgres) onProgres(meilleure);
      if (assez()) fin();
    }, (e) => {
      erreur = e;
      if (e.code === 1) fin(); // refus : inutile d'attendre
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: maximum });
  });
}

export function messageErreurGeo(e) {
  if (e && e.code === 1) {
    return IOS
      ? 'Localisation refusée. Sur iPhone : Réglages › Confidentialité et sécurité › Service de localisation : active-le, puis « Sites web Safari » › « Lorsque l’app est active », avec « Position exacte ». Ferme et rouvre l’app.'
      : 'Localisation refusée. Dans Chrome : ⋮ › Paramètres › Paramètres des sites › Position, autorise ce site. Dans les réglages Android, Chrome doit avoir accès à la position exacte.';
  }
  if (e && e.code === 0) return "La localisation n'est pas disponible sur cet appareil.";
  if (location.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(location.hostname)) return 'La localisation demande une adresse en https://.';
  return 'Position introuvable. Réessaie à découvert, loin des murs.';
}
