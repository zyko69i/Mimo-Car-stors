import { validerEtat } from "../core/validation.js";

const CLE = "pieces-detachees:v1";
const ETAT_VIDE = { epaves: [], pieces: [], ventes: [], clients: [], depenses: [] };
const SEUIL_AVERTISSEMENT_OCTETS = 4 * 1024 * 1024;
const DB_NAME = "mimouni-car-store";
const DB_VERSION = 1;
const STORE_NAME = "donnees";
export const ID_ONGLET = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
let canalNotification;
// Sérialise les écritures pour qu'une sauvegarde ancienne ne puisse pas écraser la plus récente.
let chaineSauvegarde = Promise.resolve();

export function estimerTailleStockage(donnees) {
  const validees = validerEtat(donnees, { accepterMeta: false });
  return JSON.stringify(validees).length * 2;
}

function indexedDBDisponible() {
  return typeof window !== "undefined" && Boolean(window.indexedDB);
}

function ouvrirBase() {
  return new Promise((resolve, reject) => {
    const requete = window.indexedDB.open(DB_NAME, DB_VERSION);
    requete.onupgradeneeded = () => {
      if (!requete.result.objectStoreNames.contains(STORE_NAME)) {
        requete.result.createObjectStore(STORE_NAME);
      }
    };
    requete.onsuccess = () => resolve(requete.result);
    requete.onerror = () => reject(requete.error || new Error("Ouverture du stockage navigateur impossible."));
    requete.onblocked = () => reject(new Error("Le stockage navigateur est bloqué par un autre onglet. Fermez les anciens onglets puis réessayez."));
  });
}

async function lireBase() {
  const db = await ouvrirBase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const requete = transaction.objectStore(STORE_NAME).get(CLE);
    let resultat;
    requete.onsuccess = () => { resultat = requete.result; };
    transaction.oncomplete = () => { db.close(); resolve(resultat); };
    transaction.onerror = () => { db.close(); reject(transaction.error || new Error("Lecture du stockage navigateur impossible.")); };
    transaction.onabort = () => { db.close(); reject(transaction.error || new Error("Lecture du stockage navigateur interrompue.")); };
  });
}

async function ecrireBase(donnees, ajouter = false) {
  const db = await ouvrirBase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const magasin = transaction.objectStore(STORE_NAME);
    if (ajouter) magasin.add(donnees, CLE);
    else magasin.put(donnees, CLE);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error || new Error("Écriture dans le stockage navigateur impossible.")); };
    transaction.onabort = () => { db.close(); reject(transaction.error || new Error("Écriture dans le stockage navigateur interrompue.")); };
  });
}

function lireAncienStockage() {
  try {
    const texte = window.localStorage?.getItem(CLE);
    if (!texte) return null;
    return validerEtat(JSON.parse(texte), { accepterMeta: false });
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("Les données locales historiques sont illisibles. Restaurez une sauvegarde JSON valide.");
    throw new Error(error?.message || "Lecture des anciennes données locales impossible.");
  }
}

function notifierAutresOnglets() {
  try {
    if (typeof window === "undefined" || typeof window.BroadcastChannel !== "function") return;
    canalNotification ||= new window.BroadcastChannel("mimouni-car-store-stockage");
    canalNotification.postMessage({ cle: CLE, onglet: ID_ONGLET, modifieLe: Date.now() });
  } catch { /* BroadcastChannel peut être indisponible dans certains navigateurs. */ }
}

export async function chargerDonnees() {
  if (typeof window === "undefined") return { ...ETAT_VIDE };

  if (indexedDBDisponible()) {
    try {
      const enregistre = await lireBase();
      if (enregistre !== undefined) return validerEtat(enregistre, { accepterMeta: false });

      // Migration non destructive : l'ancien localStorage reste intact.
      const ancien = lireAncienStockage();
      if (!ancien) return { ...ETAT_VIDE };
      try {
        await ecrireBase(ancien, true);
      } catch {
        // Un autre onglet peut avoir migré ou enregistré en premier.
      }
      const apresMigration = await lireBase();
      return apresMigration === undefined ? ancien : validerEtat(apresMigration, { accepterMeta: false });
    } catch (error) {
      throw new Error(error?.message || "Le stockage navigateur est inaccessible. Vos données existantes ne sont pas supprimées.");
    }
  }

  try {
    const texte = window.localStorage?.getItem(CLE);
    if (!texte) return { ...ETAT_VIDE };
    return validerEtat(JSON.parse(texte), { accepterMeta: false });
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("Les données locales sont illisibles. Exportez ou restaurez une sauvegarde JSON valide.");
    throw new Error(error?.message || "Les données locales ne respectent pas les règles métier.");
  }
}

export async function sauvegarderDonnees(donnees) {
  if (typeof window === "undefined") return;
  const validees = validerEtat(donnees, { accepterMeta: false });
  const operation = chaineSauvegarde.catch(() => {}).then(async () => {
    if (indexedDBDisponible()) {
      try {
        await ecrireBase(validees);
        notifierAutresOnglets();
        return;
      } catch (error) {
        if (error?.name === "QuotaExceededError" || error?.name === "NS_ERROR_DOM_QUOTA_REACHED") {
          throw new Error("Le stockage du navigateur a atteint son quota. Exportez immédiatement une sauvegarde JSON sur un autre support. Les données déjà enregistrées ne sont pas supprimées.");
        }
        throw new Error(error?.message || "La sauvegarde dans le stockage navigateur a échoué. Les données existantes sont conservées.");
      }
    }

    try {
      window.localStorage.setItem(CLE, JSON.stringify(validees));
      notifierAutresOnglets();
    } catch (error) {
      if (error?.name === "QuotaExceededError" || error?.name === "NS_ERROR_DOM_QUOTA_REACHED") {
        throw new Error("Le stockage local du navigateur est presque plein ou a atteint sa limite. Exportez immédiatement une sauvegarde JSON. Aucune donnée existante n’a été supprimée.");
      }
      throw new Error("La sauvegarde locale a échoué. Vérifiez l’espace disponible et les autorisations de stockage du navigateur.");
    }
  });
  chaineSauvegarde = operation.catch(() => {});
  return operation;
}

export async function demanderStockagePersistant() {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function obtenirQuotaStockage() {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null;
  try {
    const estimation = await navigator.storage.estimate();
    return {
      utilise: Number.isFinite(estimation.usage) ? estimation.usage : null,
      quota: Number.isFinite(estimation.quota) ? estimation.quota : null,
    };
  } catch {
    return null;
  }
}

export { CLE as CLE_STOCKAGE, ETAT_VIDE, SEUIL_AVERTISSEMENT_OCTETS };
