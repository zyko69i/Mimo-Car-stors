const CLE = "pieces-detachees:v1";
const ETAT_VIDE = { epaves: [], pieces: [], ventes: [], clients: [] };

function normaliser(donnees) {
  if (!donnees || typeof donnees !== "object" || Array.isArray(donnees)) return { ...ETAT_VIDE };
  return Object.fromEntries(Object.keys(ETAT_VIDE).map((cle) => [cle, Array.isArray(donnees[cle]) ? donnees[cle] : []]));
}

export async function chargerDonnees() {
  if (typeof window === "undefined") return { ...ETAT_VIDE };
  try {
    const texte = window.localStorage.getItem(CLE);
    return texte ? normaliser(JSON.parse(texte)) : { ...ETAT_VIDE };
  } catch {
    throw new Error("Les données locales sont illisibles. Essayez de restaurer une sauvegarde JSON.");
  }
}

export async function sauvegarderDonnees(donnees) {
  if (typeof window === "undefined") return;
  const validees = normaliser(donnees);
  try {
    window.localStorage.setItem(CLE, JSON.stringify(validees));
  } catch {
    throw new Error("La sauvegarde locale a échoué. Vérifiez l’espace disponible dans le navigateur.");
  }
}

export { CLE as CLE_STOCKAGE };
