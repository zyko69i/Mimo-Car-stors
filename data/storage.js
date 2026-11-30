import { validerEtat } from "../core/validation.js";

const CLE = "pieces-detachees:v1";
const ETAT_VIDE = { epaves: [], pieces: [], ventes: [], clients: [] };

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
  try {
    window.localStorage.setItem(CLE, JSON.stringify(validees));
  } catch {
    throw new Error("La sauvegarde locale a échoué. Vérifiez l’espace disponible dans le navigateur.");
  }
}

export { CLE as CLE_STOCKAGE, ETAT_VIDE };
