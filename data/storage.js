import { validerEtat } from "../core/validation.js";

const CLE = "pieces-detachees:v1";
const ETAT_VIDE = { epaves: [], pieces: [], ventes: [], clients: [] };
const SEUIL_AVERTISSEMENT_OCTETS = 4 * 1024 * 1024;

// localStorage compte généralement les chaînes en UTF-16 : 2 octets par unité de code.
export function estimerTailleStockage(donnees) {
  const validees = validerEtat(donnees, { accepterMeta: false });
  return JSON.stringify(validees).length * 2;
}

export async function chargerDonnees() {
  if (typeof window === "undefined") return { ...ETAT_VIDE };
  try {
    const texte = window.localStorage.getItem(CLE);
    if (!texte) return { ...ETAT_VIDE };
    const donnees = JSON.parse(texte);
    return validerEtat(donnees, { accepterMeta: false });
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("Les données locales sont illisibles. Exportez ou restaurez une sauvegarde JSON valide.");
    throw new Error(error?.message || "Les données locales ne respectent pas les règles métier.");
  }
}

export async function sauvegarderDonnees(donnees) {
  if (typeof window === "undefined") return;
  const validees = validerEtat(donnees, { accepterMeta: false });
  const texte = JSON.stringify(validees);
  try {
    window.localStorage.setItem(CLE, texte);
  } catch (error) {
    if (error?.name === "QuotaExceededError" || error?.name === "NS_ERROR_DOM_QUOTA_REACHED") {
      throw new Error("Le stockage local du navigateur est presque plein ou a atteint sa limite. Exportez immédiatement une sauvegarde JSON. Aucune donnée existante n’a été supprimée.");
    }
    throw new Error("La sauvegarde locale a échoué. Vérifiez l’espace disponible et les autorisations de stockage du navigateur.");
  }
}

export { CLE as CLE_STOCKAGE, ETAT_VIDE, SEUIL_AVERTISSEMENT_OCTETS };
