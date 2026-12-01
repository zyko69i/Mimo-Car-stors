import { validerEtat } from "../core/validation.js";

const clean = (value, label, max) => { const text = String(value ?? "").trim(); if (!text || text.length > max) throw new Error(`${label} est obligatoire (maximum ${max} caractères).`); return text; };
const normaliserTelephone = (value) => String(value ?? "").trim().replace(/\D/g, "");
export function vendrePiece(etat, { pieceId, client = {} } = {}) {
  validerEtat(etat, { accepterMeta: false });
  const pieces = etat.pieces;
  const piece = pieces.find((element) => element.id === pieceId);
  if (!piece) throw new Error("La pièce sélectionnée est introuvable.");
  if (piece.statut !== "en stock" || etat.ventes.some((vente) => vente.pieceId === pieceId)) throw new Error("Cette pièce n’est plus disponible à la vente.");
  const nomClient = clean(client.nom, "Le nom du client", 120);
  const email = String(client.email ?? "").trim().toLowerCase();
  const telephone = String(client.telephone ?? "").trim();
  if (email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error("L’adresse courriel est invalide.");
  if (telephone.length > 40 || (telephone && !/^[+\d().\s-]{5,40}$/.test(telephone))) throw new Error("Le numéro de téléphone est invalide.");
  const telephoneNormalise = normaliserTelephone(telephone);
  const clientsParEmail = email ? etat.clients.filter((element) => element.email.toLowerCase() === email) : [];
  const clientsParTelephone = telephoneNormalise ? etat.clients.filter((element) => normaliserTelephone(element.telephone) === telephoneNormalise) : [];
  const correspondances = new Map([...clientsParEmail, ...clientsParTelephone].map((element) => [element.id, element]));
  if (correspondances.size > 1) throw new Error("Les coordonnées saisies correspondent à plusieurs clients existants. Vérifiez le courriel et le téléphone avant d’enregistrer la vente.");
  const clientExistant = correspondances.values().next().value;
  const clients = [...etat.clients];
  if (!clientExistant) { clientExistant = { id: globalThis.crypto.randomUUID(), nom: nomClient, email, telephone, dateCreation: new Date().toISOString() }; clients.push(clientExistant); }
  else { clientExistant = { ...clientExistant, nom: nomClient, email: email || clientExistant.email, telephone: telephone || clientExistant.telephone }; clients[clients.findIndex((element) => element.id === clientExistant.id)] = clientExistant; }
  const epave = etat.epaves.find((element) => element.id === piece.epaveId);
  if (!epave) throw new Error("L’épave d’origine de cette pièce est introuvable.");
  const nombrePieces = pieces.filter((element) => element.epaveId === epave.id).length;
  const cout = Math.round((Number(epave.prixAchat) / Math.max(1, nombrePieces)) * 100) / 100;
  const prixVente = Number(piece.prixVente);
  if (!Number.isFinite(prixVente) || prixVente < 0 || prixVente > 1_000_000_000) throw new Error("Le prix de vente est invalide.");
  const dateVente = new Date().toISOString();
  const vente = { id: globalThis.crypto.randomUUID(), pieceId: piece.id, clientId: clientExistant.id, clientNom: nomClient, dateVente, prixVente, cout, benefice: Math.round((prixVente - cout) * 100) / 100 };
  const resultat = { ...etat, pieces: pieces.map((element) => element.id === piece.id ? { ...element, statut: "vendu", dateVente } : element), ventes: [...etat.ventes, vente], clients };
  validerEtat(resultat, { accepterMeta: false });
  return resultat;
}
