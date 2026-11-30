"use client";

import { useEffect, useState } from "react";
import { chargerDonnees, sauvegarderDonnees } from "../data/storage";
import { creerEpave } from "../core/epaves";
import { creerPiece } from "../core/pieces";
import { vendrePiece } from "../ventes/ventes";
import { exporterCSV, exporterSauvegardeJSON } from "../core/export";

const ETAT_INITIAL = { epaves: [], pieces: [], ventes: [], clients: [] };
const euro = (montant) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(Number(montant) || 0);

export default function PageAccueil() {
  const [donnees, setDonnees] = useState(ETAT_INITIAL);
  const [pret, setPret] = useState(false);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    let actif = true;
    chargerDonnees().then((etat) => { if (actif) setDonnees(etat); })
      .catch((e) => { if (actif) setErreur(e.message || "Le chargement des données a échoué."); })
      .finally(() => { if (actif) setPret(true); });
    return () => { actif = false; };
  }, []);

  useEffect(() => {
    if (!pret) return;
    sauvegarderDonnees(donnees).catch((e) => setErreur(e.message || "La sauvegarde a échoué."));
  }, [donnees, pret]);

  function executer(action) { setErreur(""); try { action(); } catch (e) { setErreur(e.message || "Une erreur est survenue."); } }

  function ajouterEpave(e) {
    e.preventDefault(); const form = e.currentTarget; const valeurs = new FormData(form);
    executer(() => { const epave = creerEpave({ marque: valeurs.get("marque"), modele: valeurs.get("modele"), annee: valeurs.get("annee"), prixAchat: valeurs.get("prixAchat") }); setDonnees((etat) => ({ ...etat, epaves: [...etat.epaves, epave] })); form.reset(); });
  }

  function ajouterPiece(e) {
    e.preventDefault(); const form = e.currentTarget; const valeurs = new FormData(form);
    executer(() => { const piece = creerPiece({ nom: valeurs.get("nom"), epaveId: valeurs.get("epaveId"), prixVente: valeurs.get("prixVente"), emplacement: valeurs.get("emplacement"), etat: valeurs.get("etat"), photoUrl: valeurs.get("photoUrl"), seuilCritique: valeurs.get("seuilCritique") }); if (!donnees.epaves.some((epave) => epave.id === piece.epaveId)) throw new Error("L’épave sélectionnée est introuvable."); setDonnees((etat) => ({ ...etat, pieces: [...etat.pieces, piece] })); form.reset(); });
  }

  function enregistrerVente(e) {
    e.preventDefault(); const form = e.currentTarget; const valeurs = new FormData(form);
    executer(() => { setDonnees((etat) => vendrePiece(etat, { pieceId: valeurs.get("pieceId"), client: { nom: valeurs.get("clientNom"), email: valeurs.get("clientEmail"), telephone: valeurs.get("clientTelephone") } })); form.reset(); });
  }

  async function importerJSON(e) {
    const input = e.target; const fichier = input.files?.[0]; if (!fichier) return; setErreur("");
    try { const sauvegarde = JSON.parse(await fichier.text()); for (const cle of ["epaves", "pieces", "ventes", "clients"]) if (!Array.isArray(sauvegarde?.[cle])) throw new Error(`Fichier invalide : la liste « ${cle} » manque.`); setDonnees({ epaves: sauvegarde.epaves, pieces: sauvegarde.pieces, ventes: sauvegarde.ventes, clients: sauvegarde.clients }); }
    catch (e) { setErreur(e.message || "Impossible d’importer ce fichier."); } finally { input.value = ""; }
  }

  if (!pret) return <main className="conteneur"><p>Chargement des données…</p></main>;
  const capitalInvesti = donnees.epaves.reduce((total, epave) => total + Number(epave.prixAchat || 0), 0);
  const chiffreAffaires = donnees.ventes.reduce((total, vente) => total + Number(vente.prixVente || 0), 0);
  const beneficeBrut = donnees.ventes.reduce((total, vente) => total + Number(vente.benefice || 0), 0);
  const piecesEnStock = donnees.pieces.filter((piece) => piece.statut === "en stock");
  const epavesParId = Object.fromEntries(donnees.epaves.map((epave) => [epave.id, epave]));

  return <main className="conteneur">
    <header className="entete"><div><p className="surtitre">Gestion d’activité</p><h1>Mimouni Car Store</h1><p className="sous-titre">Suivez vos épaves, votre stock et vos ventes.</p></div><button className="bouton secondaire" type="button" onClick={() => executer(() => exporterSauvegardeJSON(donnees))}>Exporter la sauvegarde JSON</button></header>
    {erreur && <p className="message-erreur" role="alert">{erreur}</p>}
    <section className="indicateurs" aria-label="Indicateurs financiers"><article className="carte-indicateur"><span>Capital investi</span><strong>{euro(capitalInvesti)}</strong></article><article className="carte-indicateur"><span>Chiffre d’affaires encaissé</span><strong>{euro(chiffreAffaires)}</strong></article><article className="carte-indicateur"><span>Bénéfice brut estimé</span><strong>{euro(beneficeBrut)}</strong></article><article className="carte-indicateur"><span>Pièces en stock</span><strong>{piecesEnStock.length}</strong></article></section>
    <section className="grille-formulaires">
      <article className="panneau"><h2>Ajouter une épave</h2><form onSubmit={ajouterEpave} className="formulaire"><label>Marque<input name="marque" required /></label><label>Modèle<input name="modele" required /></label><label>Année<input name="annee" type="number" min="1900" max="2100" /></label><label>Prix d’achat (€)<input name="prixAchat" type="number" min="0" step="0.01" required /></label><button className="bouton principal" type="submit">Enregistrer l’épave</button></form></article>
      <article className="panneau"><h2>Ajouter une pièce</h2>{donnees.epaves.length === 0 ? <p className="aide">Ajoutez d’abord une épave.</p> : <form onSubmit={ajouterPiece} className="formulaire"><label>Nom de la pièce<input name="nom" required /></label><label>Épave d’origine<select name="epaveId" required defaultValue=""><option value="" disabled>Choisir une épave</option>{donnees.epaves.map((epave) => <option key={epave.id} value={epave.id}>{epave.marque} {epave.modele} ({epave.annee || "année inconnue"})</option>)}</select></label><label>Prix de vente prévu (€)<input name="prixVente" type="number" min="0" step="0.01" defaultValue="0" /></label><label>Emplacement<input name="emplacement" placeholder="Ex. étagère A3" /></label><label>État<input name="etat" placeholder="Ex. bon état" /></label><label>Lien photo<input name="photoUrl" type="url" placeholder="https://" /></label><label>Seuil critique<input name="seuilCritique" type="number" min="0" defaultValue="0" /></label><button className="bouton principal" type="submit">Ajouter au stock</button></form>}</article>
      <article className="panneau"><h2>Enregistrer une vente</h2>{piecesEnStock.length === 0 ? <p className="aide">Aucune pièce disponible à la vente.</p> : <form onSubmit={enregistrerVente} className="formulaire"><label>Pièce<select name="pieceId" required defaultValue=""><option value="" disabled>Choisir une pièce</option>{piecesEnStock.map((piece) => <option key={piece.id} value={piece.id}>{piece.nom} — {euro(piece.prixVente)}</option>)}</select></label><label>Nom du client<input name="clientNom" required /></label><label>Courriel<input name="clientEmail" type="email" /></label><label>Téléphone<input name="clientTelephone" type="tel" /></label><button className="bouton principal" type="submit">Confirmer la vente</button></form>}</article>
    </section>
    <section className="panneau section-table"><div className="titre-section"><div><h2>Inventaire</h2><p className="aide">{donnees.pieces.length} pièce(s) enregistrée(s)</p></div><button className="bouton secondaire" type="button" onClick={() => executer(() => exporterCSV("inventaire.csv", [["Pièce","Marque","Modèle","Année","Statut","Emplacement","Prix prévu"], ...donnees.pieces.map((piece) => { const epave = epavesParId[piece.epaveId] || {}; return [piece.nom,epave.marque,epave.modele,epave.annee,piece.statut,piece.emplacement,piece.prixVente]; })]))}>Exporter le stock CSV</button></div>
      {donnees.pieces.length === 0 ? <p className="aide">L’inventaire est vide.</p> : <div className="table-defilante"><table><thead><tr><th>Pièce</th><th>Véhicule d’origine</th><th>Emplacement</th><th>Prix prévu</th><th>Statut</th></tr></thead><tbody>{donnees.pieces.map((piece) => { const epave = epavesParId[piece.epaveId]; const statut = String(piece.statut || "en stock"); const alerte = statut === "en stock" && Number(piece.seuilCritique) > 0 && piecesEnStock.filter((p) => p.epaveId === piece.epaveId).length <= Number(piece.seuilCritique); return <tr key={piece.id}><td>{piece.nom}{alerte && <span className="badge"> Seuil critique</span>}</td><td>{epave ? `${epave.marque} ${epave.modele} ${epave.annee || ""}` : "Épave introuvable"}</td><td>{piece.emplacement || "—"}</td><td>{euro(piece.prixVente)}</td><td><span className={`badge statut-${statut.replaceAll(" ", "-")}`}>{statut}</span></td></tr>; })}</tbody></table></div>}
    </section>
    <section className="panneau section-table"><div className="titre-section"><div><h2>Historique des ventes</h2><p className="aide">{donnees.ventes.length} vente(s) enregistrée(s)</p></div><button className="bouton secondaire" type="button" onClick={() => executer(() => { const pieces = Object.fromEntries(donnees.pieces.map((piece) => [piece.id,piece])); const clients = Object.fromEntries(donnees.clients.map((client) => [client.id,client])); exporterCSV("ventes.csv", [["Date","Pièce","Client","Prix de vente","Coût estimé","Bénéfice"], ...donnees.ventes.map((vente) => [vente.dateVente,pieces[vente.pieceId]?.nom || "Pièce introuvable",clients[vente.clientId]?.nom || "Client introuvable",vente.prixVente,vente.cout,vente.benefice])]); })}>Exporter les ventes CSV</button></div>
      {donnees.ventes.length === 0 ? <p className="aide">Aucune vente enregistrée.</p> : <div className="table-defilante"><table><thead><tr><th>Date</th><th>Pièce</th><th>Client</th><th>Vente</th><th>Coût estimé</th><th>Bénéfice</th></tr></thead><tbody>{[...donnees.ventes].reverse().map((vente) => { const piece = donnees.pieces.find((p) => p.id === vente.pieceId); const client = donnees.clients.find((c) => c.id === vente.clientId); return <tr key={vente.id}><td>{new Date(vente.dateVente).toLocaleDateString("fr-FR")}</td><td>{piece?.nom || "Pièce introuvable"}</td><td>{client?.nom || "Client introuvable"}</td><td>{euro(vente.prixVente)}</td><td>{euro(vente.cout)}</td><td>{euro(vente.benefice)}</td></tr>; })}</tbody></table></div>}
    </section>
    <section className="panneau sauvegarde"><div><h2>Restaurer une sauvegarde</h2><p className="aide">L’import remplace les données actuellement stockées dans ce navigateur.</p></div><label className="bouton secondaire bouton-fichier">Importer un fichier JSON<input type="file" accept="application/json,.json" onChange={importerJSON} /></label></section>
  </main>;
}
