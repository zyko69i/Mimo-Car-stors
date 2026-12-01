const nombre = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const arrondi = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const dateValide = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

function repartirMontant(montant, lignes, poids) {
  const totalPoids = lignes.reduce((total, ligne) => total + Math.max(0, nombre(poids(ligne))), 0);
  if (!lignes.length || montant <= 0) return new Map();
  const poidsEffectifs = totalPoids > 0 ? lignes.map((ligne) => Math.max(0, nombre(poids(ligne)))) : lignes.map(() => 1);
  const denominateur = poidsEffectifs.reduce((total, valeur) => total + valeur, 0);
  const resultat = new Map();
  let restant = arrondi(montant);
  lignes.forEach((ligne, index) => {
    const part = index === lignes.length - 1
      ? restant
      : arrondi(montant * poidsEffectifs[index] / denominateur);
    resultat.set(ligne.id, part);
    restant = arrondi(restant - part);
  });
  return resultat;
}

export function calculerIndicateursFinanciers(donnees, nombreMois = 6, maintenant = new Date()) {
  const epaves = Array.isArray(donnees?.epaves) ? donnees.epaves : [];
  const pieces = Array.isArray(donnees?.pieces) ? donnees.pieces : [];
  const ventes = Array.isArray(donnees?.ventes) ? donnees.ventes : [];
  const depenses = Array.isArray(donnees?.depenses) ? donnees.depenses : [];
  const epavesParId = new Map(epaves.map((epave) => [epave.id, epave]));
  const piecesParId = new Map(pieces.map((piece) => [piece.id, piece]));
  const quantitesParEpave = new Map();
  for (const piece of pieces) quantitesParEpave.set(piece.epaveId, (quantitesParEpave.get(piece.epaveId) || 0) + 1);

  const coutUnitaireEstime = (piece) => {
    const epave = epavesParId.get(piece.epaveId);
    return epave ? nombre(epave.prixAchat) / Math.max(1, quantitesParEpave.get(piece.epaveId) || 0) : 0;
  };
  const capitalAchats = arrondi(epaves.reduce((total, epave) => total + nombre(epave.prixAchat), 0));
  const chiffreAffaires = arrondi(ventes.reduce((total, vente) => total + nombre(vente.prixVente), 0));
  const coutRevientVendu = arrondi(ventes.reduce((total, vente) => total + nombre(vente.cout), 0));
  const beneficeRealise = arrondi(ventes.reduce((total, vente) => total + nombre(vente.benefice), 0));
  const totalDepenses = arrondi(depenses.reduce((total, depense) => total + nombre(depense.montant), 0));
  const resultatNet = arrondi(beneficeRealise - totalDepenses);
  const depensesParCategorie = [...depenses.reduce((groupes, depense) => {
    const categorie = depense.categorie || "Autres";
    groupes.set(categorie, (groupes.get(categorie) || 0) + nombre(depense.montant));
    return groupes;
  }, new Map())].map(([categorie, montant]) => ({ categorie, montant: arrondi(montant) })).sort((a, b) => b.montant - a.montant);
  const piecesEnStock = pieces.filter((piece) => piece.statut === "en stock");
  const piecesReservees = pieces.filter((piece) => piece.statut === "réservé");
  const valeurStock = arrondi(piecesEnStock.reduce((total, piece) => total + nombre(piece.prixVente), 0));
  const coutStockEstime = arrondi(piecesEnStock.reduce((total, piece) => total + coutUnitaireEstime(piece), 0));
  const margePotentielleStock = arrondi(valeurStock - coutStockEstime);
  const nombreVentes = ventes.length;
  const panierMoyen = nombreVentes ? arrondi(chiffreAffaires / nombreVentes) : 0;
  const tauxMarge = chiffreAffaires ? beneficeRealise / chiffreAffaires : 0;

  const nombreDeMois = Math.min(24, Math.max(3, Math.trunc(nombreMois) || 6));
  const mois = [];
  const indexParMois = new Map();
  for (let decalage = nombreDeMois - 1; decalage >= 0; decalage -= 1) {
    const date = new Date(maintenant.getFullYear(), maintenant.getMonth() - decalage, 1);
    const cle = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    indexParMois.set(cle, mois.length);
    mois.push({ cle, libelle: date.toLocaleDateString("fr-FR", { month: "short" }).replace(".", ""), revenu: 0, benefice: 0, ventes: 0 });
  }
  for (const vente of ventes) {
    const date = dateValide(vente.dateVente);
    if (!date) continue;
    const cle = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const index = indexParMois.get(cle);
    if (index === undefined) continue;
    mois[index].revenu += nombre(vente.prixVente);
    mois[index].benefice += nombre(vente.benefice);
    mois[index].ventes += 1;
  }
  const evolution = mois.map((ligne) => ({ ...ligne, revenu: arrondi(ligne.revenu), benefice: arrondi(ligne.benefice) }));

  const parVehicule = new Map(epaves.map((epave) => [epave.id, {
    id: epave.id,
    nom: `${epave.marque} ${epave.modele}`,
    ventes: 0,
    revenu: 0,
    benefice: 0,
    prixAchat: nombre(epave.prixAchat),
  }]));
  const parCategorie = new Map();
  for (const vente of ventes) {
    const piece = piecesParId.get(vente.pieceId);
    if (!piece) continue;
    const vehicule = parVehicule.get(piece.epaveId);
    if (vehicule) {
      vehicule.ventes += 1;
      vehicule.revenu += nombre(vente.prixVente);
      vehicule.benefice += nombre(vente.benefice);
    }
    const categorie = piece.categorie || "Non classée";
    const ligne = parCategorie.get(categorie) || { nom: categorie, ventes: 0, revenu: 0, benefice: 0 };
    ligne.ventes += 1;
    ligne.revenu += nombre(vente.prixVente);
    ligne.benefice += nombre(vente.benefice);
    parCategorie.set(categorie, ligne);
  }

  const depensesDirectes = new Map();
  let depensesGenerales = 0;
  for (const depense of depenses) {
    const montant = nombre(depense.montant);
    if (depense.epaveId && parVehicule.has(depense.epaveId)) {
      depensesDirectes.set(depense.epaveId, (depensesDirectes.get(depense.epaveId) || 0) + montant);
    } else {
      depensesGenerales += montant;
    }
  }
  const vehicules = [...parVehicule.values()];
  // On utilise une seule base de répartition pour l'ensemble du parc : bénéfice brut positif,
  // sinon chiffre d'affaires, sinon prix d'achat, puis répartition égale.
  const beneficesPositifs = vehicules.reduce((total, ligne) => total + Math.max(0, ligne.benefice), 0);
  const chiffreAffairesVehicules = vehicules.reduce((total, ligne) => total + Math.max(0, ligne.revenu), 0);
  const achatsVehicules = vehicules.reduce((total, ligne) => total + Math.max(0, ligne.prixAchat), 0);
  const poidsGeneral = beneficesPositifs > 0
    ? (ligne) => Math.max(0, ligne.benefice)
    : chiffreAffairesVehicules > 0
      ? (ligne) => Math.max(0, ligne.revenu)
      : achatsVehicules > 0
        ? (ligne) => Math.max(0, ligne.prixAchat)
        : () => 1;
  const repartitionGenerale = repartirMontant(depensesGenerales, vehicules, poidsGeneral);
  const performancesVehicules = vehicules.map((ligne) => {
    const directes = arrondi(depensesDirectes.get(ligne.id) || 0);
    const quotePartGenerale = arrondi(repartitionGenerale.get(ligne.id) || 0);
    const depensesVehicule = arrondi(directes + quotePartGenerale);
    return {
      id: ligne.id,
      nom: ligne.nom,
      ventes: ligne.ventes,
      revenu: arrondi(ligne.revenu),
      benefice: arrondi(ligne.benefice),
      depensesDirectes: directes,
      quotePartDepensesGenerales: quotePartGenerale,
      depenses: depensesVehicule,
      resultatNet: arrondi(ligne.benefice - depensesVehicule),
    };
  }).sort((a, b) => b.resultatNet - a.resultatNet);
  const depensesNonAffectees = vehicules.length ? 0 : arrondi(depensesGenerales);
  const performancesCategories = [...parCategorie.values()]
    .map((ligne) => ({ ...ligne, revenu: arrondi(ligne.revenu), benefice: arrondi(ligne.benefice) }))
    .sort((a, b) => b.benefice - a.benefice);

  return {
    capitalAchats, chiffreAffaires, coutRevientVendu, beneficeRealise, totalDepenses, resultatNet,
    depensesParCategorie, nombreDepenses: depenses.length, depensesNonAffectees, tauxMarge,
    nombreVentes, panierMoyen, nombreVehicules: epaves.length,
    nombrePiecesEnStock: piecesEnStock.length, nombrePiecesReservees: piecesReservees.length,
    valeurStock, coutStockEstime, margePotentielleStock,
    ecartVentesAchats: arrondi(chiffreAffaires - capitalAchats),
    evolution, performancesVehicules, performancesCategories,
    ventesRecentes: [...ventes].sort((a, b) => (dateValide(b.dateVente)?.getTime() || 0) - (dateValide(a.dateVente)?.getTime() || 0)).slice(0, 6),
  };
}
