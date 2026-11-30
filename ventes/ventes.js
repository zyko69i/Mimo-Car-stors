import { randomUUID } from "node:crypto";

export function vendrePiece(etat, { pieceId, client = {} }) {
  const pieces = Array.isArray(etat?.pieces) ? etat.pieces : [];
  const epaves = Array.isArray(etat?.epaves) ? etat.epaves : [];
  const ventes = Array.isArray(etat?.ventes) ? etat.ventes : [];
  const clients = Array.isArray(etat?.clients) ? [...etat.clients] : [];
  const piece = pieces.find((element) => element.id === pieceId);
  if (!piece) throw new Error("La pièce sélectionnée est introuvable.");
  if (piece.statut !== "en stock") throw new Error("Cette pièce n’est plus disponible à la vente.");
  const nomClient = String(client.nom || "").trim();
  const email = String(client.email || "").trim().toLowerCase();
  const telephone = String(client.telephone || "").trim();
  if (!nomClient) throw new Error("Le nom du client est obligatoire.");
  let clientExistant = clients.find((element) => (email && element.email?.toLowerCase() === email) || (telephone && element.telephone === telephone));
  if (!clientExistant) {
    clientExistant = { id: globalThis.crypto.randomUUID(), nom: nomClient, email, telephone, dateCreation: new Date().toISOString() };
    clients.push(clientExistant);
  } else {
    clientExistant = { ...clientExistant, nom: nomClient, email: email || clientExistant.email || "", telephone: telephone || clientExistant.telephone || "" };
    clients[clients.findIndex((element) => element.id === clientExistant.id)] = clientExistant;
  }
  const epave = epaves.find((element) => element.id === piece.epaveId);
  if (!epave) throw new Error("L’épave d’origine de cette pièce est introuvable.");
  const nombrePieces = pieces.filter((element) => element.epaveId === epave.id).length;
  const cout = nombrePieces ? Number(epave.prixAchat || 0) / nombrePieces : 0;
  const prixVente = Number(piece.prixVente);
  if (!Number.isFinite(prixVente) || prixVente < 0) throw new Error("Le prix de vente est invalide.");
  const dateVente = new Date().toISOString();
  const vente = { id: globalThis.crypto.randomUUID(), pieceId: piece.id, clientId: clientExistant.id, dateVente, prixVente, cout, benefice: prixVente - cout };
  return { ...etat, pieces: pieces.map((element) => element.id === piece.id ? { ...element, statut: "vendu", dateVente } : element), ventes: [...ventes, vente], clients };
}
