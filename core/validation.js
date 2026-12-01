const LISTS = ["epaves", "pieces", "ventes", "clients", "depenses"];
const ROOT_KEYS = new Set([...LISTS, "version", "exporteLe"]);
const SCHEMAS = {
  epaves: { required: ["id", "marque", "modele", "annee", "prixAchat", "dateAchat"], allowed: ["id", "marque", "modele", "annee", "prixAchat", "dateAchat", "photos", "immatriculation", "vin", "motorisation", "carburant", "boite", "kilometrage"] },
  pieces: { required: ["id", "nom", "epaveId", "prixVente", "emplacement", "etat", "photoUrl", "seuilCritique", "statut", "dateAjout"], allowed: ["id", "nom", "epaveId", "prixVente", "emplacement", "etat", "photoUrl", "seuilCritique", "statut", "dateAjout", "dateVente", "reference", "categorie", "rubrique", "photos", "referenceConstructeur", "fabricant", "compatibilite", "notes"] },
  ventes: { required: ["id", "pieceId", "clientId", "dateVente", "prixVente", "cout", "benefice"], allowed: ["id", "pieceId", "clientId", "clientNom", "dateVente", "prixVente", "cout", "benefice"] },
  clients: { required: ["id", "nom", "email", "telephone", "dateCreation"], allowed: ["id", "nom", "email", "telephone", "dateCreation"] },
  depenses: { required: ["id", "date", "categorie", "montant", "description", "fournisseur", "epaveId"], allowed: ["id", "date", "categorie", "montant", "description", "fournisseur", "epaveId"] },
};
const fail = (message) => { throw new Error(message); };
const object = (value, label) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(`${label} doit être un objet.`);
  return value;
};
const text = (value, label, { required = true, max = 200 } = {}) => {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) fail(`${label} est invalide.`);
  return value.trim();
};
const date = (value, label) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value))) fail(`${label} est invalide.`);
  const parsed = new Date(value);
  if (parsed.toISOString() !== value) fail(`${label} doit être une date ISO valide.`);
};
const amount = (value, label, { signed = false, precision = true } = {}) => {
  if (typeof value !== "number" || !Number.isFinite(value) || (!signed && value < 0) || Math.abs(value) > 1_000_000_000 || (precision && Math.abs(Math.round(value * 100) - value * 100) > 1e-8)) fail(`${label} doit être un montant valide${signed ? "" : ", positif ou nul"} (maximum 1 milliard €, deux décimales).`);
};
function validerPhotos(photos, label, maximum) {
  if (!Array.isArray(photos) || photos.length > maximum) fail(`${label} : nombre de photos invalide.`);
  for (const photo of photos) {
    if (typeof photo !== "string" || photo.length > 2_800_000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(photo)) fail(`${label} : image invalide ou trop volumineuse (2 Mo maximum par photo).`);
  }
}
function assertShape(item, type, index) {
  object(item, `${type}[${index}]`);
  const schema = SCHEMAS[type];
  for (const key of Object.keys(item)) if (!schema.allowed.includes(key)) fail(`Champ inattendu « ${type}.${key} ».`);
  for (const key of schema.required) if (!(key in item)) fail(`Champ manquant « ${type}.${key} ».`);
  text(item.id, `${type}[${index}].id`, { max: 100 });
  if (type === "epaves") {
    text(item.marque, "Marque", { max: 80 }); text(item.modele, "Modèle", { max: 100 });
    if (item.annee !== null && (!Number.isInteger(item.annee) || item.annee < 1900 || item.annee > 2100)) fail("Année d’épave invalide.");
    amount(item.prixAchat, "Prix d’achat"); date(item.dateAchat, "Date d’achat");
    for (const key of ["immatriculation", "vin", "motorisation", "carburant", "boite"]) if (item[key] !== undefined) text(item[key], key, { required: false, max: key === "vin" ? 40 : key === "immatriculation" ? 20 : 80 });
    if (item.kilometrage !== undefined && item.kilometrage !== null && (!Number.isInteger(item.kilometrage) || item.kilometrage < 0 || item.kilometrage > 10_000_000)) fail("Kilométrage du véhicule invalide.");
    if (item.photos !== undefined) validerPhotos(item.photos, "Photos du véhicule", 6);
  } else if (type === "pieces") {
    text(item.nom, "Nom de pièce", { max: 120 }); text(item.epaveId, "Référence d’épave", { max: 100 });
    for (const key of ["emplacement", "etat"]) text(item[key], key, { required: false, max: 120 });
    text(item.photoUrl, "Lien photo", { required: false, max: 2048 });
    if (item.reference !== undefined) text(item.reference, "Référence de pièce", { max: 40 });
    if (item.categorie !== undefined) text(item.categorie, "Catégorie de pièce", { required: false, max: 80 });
    if (item.rubrique !== undefined) text(item.rubrique, "Rubrique de pièce", { required: false, max: 80 });
    for (const key of ["referenceConstructeur", "fabricant", "compatibilite", "notes"]) if (item[key] !== undefined) text(item[key], key, { required: false, max: 120 });
    if (item.photos !== undefined) validerPhotos(item.photos, "Photos de la pièce", 4);
    if (item.photoUrl) { let url; try { url = new URL(item.photoUrl); } catch { fail("Lien photo invalide."); } if (!["http:", "https:"].includes(url.protocol)) fail("Le lien photo doit utiliser HTTP ou HTTPS."); }
    amount(item.prixVente, "Prix de vente");
    if (!Number.isInteger(item.seuilCritique) || item.seuilCritique < 0 || item.seuilCritique > 1_000_000) fail("Seuil critique invalide.");
    if (!["en stock", "réservé", "vendu"].includes(item.statut)) fail("Statut de pièce invalide."); date(item.dateAjout, "Date d’ajout");
    if (item.dateVente !== undefined) date(item.dateVente, "Date de vente");
  } else if (type === "clients") {
    text(item.nom, "Nom client", { max: 120 }); text(item.email, "Courriel", { required: false, max: 254 });
    if (item.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item.email)) fail("Courriel client invalide.");
    text(item.telephone, "Téléphone", { required: false, max: 40 }); date(item.dateCreation, "Date de création client");
  } else if (type === "depenses") {
    date(item.date, "Date de dépense");
    if (!["Transport", "Remorquage", "Pièces et fournitures", "Réparation / préparation", "Stockage", "Administratif", "Autres"].includes(item.categorie)) fail("Catégorie de dépense invalide.");
    amount(item.montant, "Montant de dépense");
    text(item.description, "Description de dépense", { max: 160 });
    text(item.fournisseur, "Fournisseur", { required: false, max: 120 });
    text(item.epaveId, "Véhicule associé", { required: false, max: 100 });
  } else {
    text(item.pieceId, "Référence de pièce", { max: 100 }); text(item.clientId, "Référence client", { max: 100 }); if (item.clientNom !== undefined) text(item.clientNom, "Nom client de la vente", { max: 120 }); date(item.dateVente, "Date de vente");
    amount(item.prixVente, "Prix de vente"); amount(item.cout, "Coût", { precision: false }); amount(item.benefice, "Bénéfice", { signed: true, precision: false });
    // Legacy sales stored unrounded cost/profit values; compare at cent precision to remain compatible.
    if (Math.round((item.prixVente - item.cout) * 100) !== Math.round(item.benefice * 100)) fail("Le bénéfice enregistré ne correspond pas au prix de vente et au coût.");
  }
}

export function validerEtat(donnees, { accepterMeta = true } = {}) {
  object(donnees, "La sauvegarde");
  for (const key of Object.keys(donnees)) if (!ROOT_KEYS.has(key)) fail(`Champ racine inattendu « ${key} ».`);
  if (!accepterMeta && ("version" in donnees || "exporteLe" in donnees)) fail("Métadonnées non attendues.");
  if (donnees.version !== undefined && donnees.version !== 1) fail("Version de sauvegarde incompatible.");
  if (donnees.exporteLe !== undefined) date(donnees.exporteLe, "Date d’export");
  for (const key of LISTS) {
    if (key === "depenses" && donnees[key] === undefined) continue;
    if (!Array.isArray(donnees[key]) || donnees[key].length > 100_000) fail(`La liste « ${key} » est manquante ou trop volumineuse.`);
  }
  const etat = { ...donnees, depenses: donnees.depenses ?? [] };
  for (const key of LISTS) {
    const ids = new Set();
    etat[key].forEach((item, index) => { assertShape(item, key, index); if (ids.has(item.id)) fail(`Identifiant dupliqué dans « ${key} ».`); ids.add(item.id); });
  }
  const epaves = new Set(etat.epaves.map((x) => x.id));
  const pieces = new Map(etat.pieces.map((x) => [x.id, x]));
  const clients = new Set(etat.clients.map((x) => x.id));
  const emailsClients = new Set();
  const telephonesClients = new Set();
  for (const client of etat.clients) {
    const email = client.email.trim().toLowerCase();
    const telephone = client.telephone.trim().replace(/\D/g, "");
    if (email) {
      if (emailsClients.has(email)) fail("Plusieurs clients utilisent la même adresse courriel.");
      emailsClients.add(email);
    }
    if (telephone) {
      if (telephonesClients.has(telephone)) fail("Plusieurs clients utilisent le même numéro de téléphone.");
      telephonesClients.add(telephone);
    }
  }
  for (const depense of etat.depenses) if (depense.epaveId && !epaves.has(depense.epaveId)) fail("Une dépense référence un véhicule absent.");
  for (const piece of etat.pieces) if (!epaves.has(piece.epaveId)) fail(`Épave introuvable pour la pièce « ${piece.nom} ».`);
  const referencesPieces = new Set();
  for (const piece of etat.pieces) { if (piece.reference) { if (referencesPieces.has(piece.reference)) fail("Une référence de pièce est utilisée plusieurs fois."); referencesPieces.add(piece.reference); } }
  const ventesPieces = new Set();
  for (const vente of etat.ventes) {
    const piece = pieces.get(vente.pieceId);
    if (!piece || !clients.has(vente.clientId)) fail("Une vente référence une pièce ou un client absent.");
    if (ventesPieces.has(vente.pieceId)) fail("Plusieurs ventes référencent la même pièce.");
    ventesPieces.add(vente.pieceId);
    if (piece.statut !== "vendu") fail("Une pièce vendue doit avoir le statut « vendu ».");
  }
  for (const piece of etat.pieces) if (piece.statut === "vendu" && !ventesPieces.has(piece.id)) fail("Une pièce au statut vendu doit posséder une vente associée.");
  return { epaves: etat.epaves, pieces: etat.pieces, ventes: etat.ventes, clients: etat.clients, depenses: etat.depenses };
}

export { LISTS as LISTES_DONNEES };
