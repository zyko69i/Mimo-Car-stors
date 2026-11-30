"use client";

import { useEffect, useMemo, useState } from "react";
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
  const [recherche, setRecherche] = useState("");
  const [filtreStock, setFiltreStock] = useState("disponibles");
  const [tri, setTri] = useState("recent");
  const [panier, setPanier] = useState([]);
  const [messageCommande, setMessageCommande] = useState("");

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

  function finaliserCommande(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const valeurs = new FormData(form);
    if (!panier.length) { setErreur("Votre panier est vide."); return; }
    try {
      const client = { nom: valeurs.get("nomClient"), email: valeurs.get("emailClient"), telephone: valeurs.get("telephoneClient") };
      let nouvelEtat = donnees;
      for (const pieceId of panier) nouvelEtat = vendrePiece(nouvelEtat, { pieceId, client });
      setDonnees(nouvelEtat);
      setPanier([]);
      setMessageCommande("Commande de démonstration enregistrée. Aucun paiement réel n’a été effectué.");
      setErreur("");
      form.reset();
    } catch (e) { setErreur(e.message || "La commande n’a pas pu être enregistrée."); }
  }

  async function importerJSON(e) {
    const input = e.target; const fichier = input.files?.[0]; if (!fichier) return; setErreur("");
    try { const sauvegarde = JSON.parse(await fichier.text()); for (const cle of ["epaves", "pieces", "ventes", "clients"]) if (!Array.isArray(sauvegarde?.[cle])) throw new Error(`Fichier invalide : la liste « ${cle} » manque.`); setDonnees({ epaves: sauvegarde.epaves, pieces: sauvegarde.pieces, ventes: sauvegarde.ventes, clients: sauvegarde.clients }); setPanier([]); }
    catch (e) { setErreur(e.message || "Impossible d’importer ce fichier."); } finally { input.value = ""; }
  }

  const epavesParId = useMemo(() => Object.fromEntries(donnees.epaves.map((epave) => [epave.id, epave])), [donnees.epaves]);
  const piecesEnStock = donnees.pieces.filter((piece) => piece.statut === "en stock");
  const piecesBoutique = useMemo(() => {
    const terme = recherche.trim().toLocaleLowerCase("fr");
    const resultat = donnees.pieces.filter((piece) => {
      if (filtreStock === "disponibles" && piece.statut !== "en stock") return false;
      if (filtreStock === "vendues" && piece.statut !== "vendu") return false;
      const epave = epavesParId[piece.epaveId] || {};
      const texte = [piece.nom, piece.etat, piece.emplacement, epave.marque, epave.modele, epave.annee].join(" ").toLocaleLowerCase("fr");
      return !terme || texte.includes(terme);
    });
    return resultat.sort((a, b) => tri === "prix-bas" ? Number(a.prixVente) - Number(b.prixVente) : tri === "prix-haut" ? Number(b.prixVente) - Number(a.prixVente) : new Date(b.dateAjout || 0) - new Date(a.dateAjout || 0));
  }, [donnees.pieces, epavesParId, recherche, filtreStock, tri]);
  const articlesPanier = panier.map((id) => donnees.pieces.find((piece) => piece.id === id)).filter(Boolean);
  const totalPanier = articlesPanier.reduce((total, piece) => total + Number(piece.prixVente || 0), 0);

  if (!pret) return <main className="conteneur"><p>Chargement des données…</p></main>;
  const capitalInvesti = donnees.epaves.reduce((total, epave) => total + Number(epave.prixAchat || 0), 0);
  const chiffreAffaires = donnees.ventes.reduce((total, vente) => total + Number(vente.prixVente || 0), 0);
  const beneficeBrut = donnees.ventes.reduce((total, vente) => total + Number(vente.benefice || 0), 0);

  return <main className="conteneur">
    <header className="topbar">
      <a className="marque" href="#accueil" aria-label="Mimo Car, accueil"><span className="marque-icone">M</span><span>MIMO<span className="marque-accent">CAR</span><small>PIÈCES AUTO</small></span></a>
      <form className="recherche-barre" onSubmit={(e) => e.preventDefault()} role="search"><label className="sr-only" htmlFor="recherche">Rechercher une pièce, un véhicule</label><input id="recherche" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher une pièce, une marque, un modèle…"/><button aria-label="Rechercher" type="submit">⌕</button></form>
      <nav className="navigation"><a href="#catalogue">Catalogue</a><a href="#gestion">Gestion</a><a className="lien-panier" href="#panier">Panier <span>{articlesPanier.length}</span></a></nav>
    </header>

    <section className="hero" id="accueil">
      <div className="hero-contenu"><p className="surtitre">LA PIÈCE QU’IL VOUS FAUT</p><h1>La bonne pièce.<br/><span>Le bon prix.</span></h1><p className="hero-texte">Pièces automobiles de réemploi, sélectionnées et référencées pour trouver facilement ce qu’il vous faut.</p><a className="bouton principal" href="#catalogue">Explorer le catalogue <span aria-hidden="true">→</span></a><div className="hero-promesses"><span>✓ Pièces contrôlées</span><span>✓ Stock actualisé</span><span>✓ Service local</span></div></div>
      <div className="hero-visuel" aria-hidden="true"><div className="cercle-technique cercle-un"/><div className="cercle-technique cercle-deux"/><div className="hero-piece">⚙</div><span className="hero-legende">AUTO PARTS / MIMO CAR</span><span className="hero-ref">MC—2025</span></div>
    </section>

    <div className="bandeau-info"><span><strong>Catalogue Mimo Car</strong> — disponibilité affichée selon l’inventaire actuel.</span><a href="#catalogue">Voir les pièces disponibles <span aria-hidden="true">→</span></a></div>
    {erreur && <p className="message-erreur" role="alert">{erreur}</p>}
    {messageCommande && <p className="message-succes" role="status">{messageCommande}</p>}

    <section className="catalogue section-principale" id="catalogue">
      <div className="section-entete"><div><p className="surtitre">TROUVEZ VOTRE PIÈCE</p><h2>Catalogue pièces auto</h2><p className="aide">{piecesBoutique.length} résultat(s) · {piecesEnStock.length} pièce(s) en stock</p></div><div className="filtres"><label><span className="sr-only">Disponibilité</span><select value={filtreStock} onChange={(e) => setFiltreStock(e.target.value)}><option value="disponibles">Disponibles</option><option value="toutes">Toutes les pièces</option><option value="vendues">Déjà vendues</option></select></label><label><span className="sr-only">Trier les pièces</span><select value={tri} onChange={(e) => setTri(e.target.value)}><option value="recent">Plus récentes</option><option value="prix-bas">Prix croissant</option><option value="prix-haut">Prix décroissant</option></select></label></div></div>
      {piecesBoutique.length === 0 ? <div className="vide-catalogue"><span>⌕</span><h3>Aucune pièce trouvée</h3><p>{donnees.pieces.length ? "Essayez une autre recherche ou modifiez vos filtres." : "Le catalogue se remplira dès que vous ajouterez des pièces dans l’espace de gestion."}</p></div> : <div className="grille-produits">{piecesBoutique.map((piece) => { const epave = epavesParId[piece.epaveId] || {}; const disponible = piece.statut === "en stock"; const dansPanier = panier.includes(piece.id); return <article className="carte-produit" key={piece.id}><div className="image-produit">{piece.photoUrl ? <img src={piece.photoUrl} alt={piece.nom} loading="lazy"/> : <div className="image-placeholder"><span>⚙</span><small>MIMO CAR · PIÈCE AUTO</small></div>}<span className={`badge-produit ${disponible ? "badge-stock" : "badge-vendue"}`}>{disponible ? "En stock" : "Vendu"}</span></div><div className="produit-corps"><p className="produit-categorie">{epave.marque || "Pièce auto"} {epave.modele || ""}</p><h3>{piece.nom}</h3><p className="produit-description">{piece.etat || "Pièce de réemploi"}{piece.emplacement ? ` · Réf. ${piece.emplacement}` : ""}</p><div className="produit-bas"><strong>{euro(piece.prixVente)}</strong><span>TVA selon régime applicable</span></div><button className={`bouton ${dansPanier ? "secondaire" : "principal"} bouton-large`} type="button" disabled={!disponible} onClick={() => { setMessageCommande(""); setPanier((actuel) => dansPanier ? actuel.filter((id) => id !== piece.id) : [...actuel, piece.id]); }}>{!disponible ? "Indisponible" : dansPanier ? "✓ Ajouté au panier" : "Ajouter au panier"}</button></div></article>; })}</div>}
    </section>

    <section className="zone-panier" id="panier"><div className="panier-entete"><div><p className="surtitre">VOTRE SÉLECTION</p><h2>Panier <span className="compteur-panier">{articlesPanier.length}</span></h2></div><span className="aide">Commande de démonstration</span></div><div className="panier-grille"><div className="panier-liste">{!articlesPanier.length ? <p className="panier-vide">Votre panier est vide. Ajoutez une pièce depuis le catalogue.</p> : articlesPanier.map((piece) => <div className="ligne-panier" key={piece.id}><div className="miniature-panier">⚙</div><div className="ligne-panier-info"><strong>{piece.nom}</strong><span>{piece.etat || "Pièce de réemploi"}</span></div><strong>{euro(piece.prixVente)}</strong><button type="button" className="retirer" onClick={() => setPanier((actuel) => actuel.filter((id) => id !== piece.id))} aria-label={`Retirer ${piece.nom} du panier`}>Retirer</button></div>)}</div><aside className="resume-commande"><h3>Résumé de commande</h3><div className="resume-ligne"><span>Articles ({articlesPanier.length})</span><span>{euro(totalPanier)}</span></div><div className="resume-ligne"><span>Livraison</span><span>À confirmer</span></div><div className="resume-total"><span>Total estimatif</span><strong>{euro(totalPanier)}</strong></div><p className="note-demo">Aucun paiement ni expédition réels ne sont déclenchés depuis cette démo.</p>{articlesPanier.length > 0 && <form onSubmit={finaliserCommande} className="formulaire formulaire-commande"><label>Nom complet<input name="nomClient" autoComplete="name" required/></label><label>Adresse e-mail<input name="emailClient" type="email" autoComplete="email" required/></label><label>Téléphone<input name="telephoneClient" type="tel" autoComplete="tel"/></label><button className="bouton principal bouton-large" type="submit">Valider la commande démo</button></form>}</aside></div></section>

    <section className="gestion" id="gestion"><div className="section-entete"><div><p className="surtitre">ESPACE ATELIER</p><h2>Pilotage du magasin</h2><p className="aide">Gestion des épaves, du stock, des ventes et des sauvegardes.</p></div><button className="bouton secondaire" type="button" onClick={() => executer(() => exporterSauvegardeJSON(donnees))}>Exporter la sauvegarde JSON</button></div>
      <section className="indicateurs" aria-label="Indicateurs financiers"><article className="carte-indicateur"><span>Capital investi</span><strong>{euro(capitalInvesti)}</strong></article><article className="carte-indicateur"><span>Chiffre d’affaires encaissé</span><strong>{euro(chiffreAffaires)}</strong></article><article className="carte-indicateur"><span>Bénéfice brut estimé</span><strong>{euro(beneficeBrut)}</strong></article><article className="carte-indicateur"><span>Pièces en stock</span><strong>{piecesEnStock.length}</strong></article></section>
      <section className="grille-formulaires"><article className="panneau"><h3>Ajouter une épave</h3><form onSubmit={ajouterEpave} className="formulaire"><label>Marque<input name="marque" required/></label><label>Modèle<input name="modele" required/></label><label>Année<input name="annee" type="number" min="1900" max="2100"/></label><label>Prix d’achat (€)<input name="prixAchat" type="number" min="0" step="0.01" required/></label><button className="bouton principal" type="submit">Enregistrer l’épave</button></form></article>
      <article className="panneau"><h3>Ajouter une pièce</h3>{!donnees.epaves.length ? <p className="aide">Ajoutez d’abord une épave.</p> : <form onSubmit={ajouterPiece} className="formulaire"><label>Nom de la pièce<input name="nom" required/></label><label>Épave d’origine<select name="epaveId" required defaultValue=""><option value="" disabled>Choisir une épave</option>{donnees.epaves.map((epave) => <option key={epave.id} value={epave.id}>{epave.marque} {epave.modele} ({epave.annee || "année inconnue"})</option>)}</select></label><label>Prix de vente prévu (€)<input name="prixVente" type="number" min="0" step="0.01" defaultValue="0"/></label><label>Emplacement / référence<input name="emplacement" placeholder="Ex. étagère A3"/></label><label>État<input name="etat" placeholder="Ex. bon état"/></label><label>URL de la photo<input name="photoUrl" type="url" placeholder="https://"/></label><label>Seuil critique<input name="seuilCritique" type="number" min="0" defaultValue="0"/></label><button className="bouton principal" type="submit">Ajouter au stock</button></form>}</article>
      <article className="panneau"><h3>Enregistrer une vente atelier</h3>{!piecesEnStock.length ? <p className="aide">Aucune pièce disponible à la vente.</p> : <form onSubmit={enregistrerVente} className="formulaire"><label>Pièce<select name="pieceId" required defaultValue=""><option value="" disabled>Choisir une pièce</option>{piecesEnStock.map((piece) => <option key={piece.id} value={piece.id}>{piece.nom} — {euro(piece.prixVente)}</option>)}</select></label><label>Nom du client<input name="clientNom" required/></label><label>Courriel<input name="clientEmail" type="email"/></label><label>Téléphone<input name="clientTelephone" type="tel"/></label><button className="bouton principal" type="submit">Confirmer la vente</button></form>}</article></section>
      <section className="panneau section-table"><div className="titre-section"><div><h3>Inventaire</h3><p className="aide">{donnees.pieces.length} pièce(s) enregistrée(s)</p></div><button className="bouton secondaire" type="button" onClick={() => executer(() => exporterCSV("inventaire.csv", [["Pièce","Marque","Modèle","Année","Statut","Emplacement","Prix prévu"], ...donnees.pieces.map((piece) => { const epave = epavesParId[piece.epaveId] || {}; return [piece.nom,epave.marque,epave.modele,epave.annee,piece.statut,piece.emplacement,piece.prixVente]; })]))}>Exporter le stock CSV</button></div>{!donnees.pieces.length ? <p className="aide">L’inventaire est vide.</p> : <div className="table-defilante"><table><thead><tr><th>Pièce</th><th>Véhicule d’origine</th><th>Emplacement</th><th>Prix prévu</th><th>Statut</th></tr></thead><tbody>{donnees.pieces.map((piece) => { const epave = epavesParId[piece.epaveId]; const statut = String(piece.statut || "en stock"); const alerte = statut === "en stock" && Number(piece.seuilCritique) > 0 && piecesEnStock.filter((p) => p.epaveId === piece.epaveId).length <= Number(piece.seuilCritique); return <tr key={piece.id}><td>{piece.nom}{alerte && <span className="badge"> Seuil critique</span>}</td><td>{epave ? `${epave.marque} ${epave.modele} ${epave.annee || ""}` : "Épave introuvable"}</td><td>{piece.emplacement || "—"}</td><td>{euro(piece.prixVente)}</td><td><span className={`badge statut-${statut.replaceAll(" ", "-")}`}>{statut}</span></td></tr>; })}</tbody></table></div>}</section>
      <section className="panneau section-table"><div className="titre-section"><div><h3>Historique des ventes</h3><p className="aide">{donnees.ventes.length} vente(s) enregistrée(s)</p></div><button className="bouton secondaire" type="button" onClick={() => executer(() => { const pieces = Object.fromEntries(donnees.pieces.map((piece) => [piece.id,piece])); const clients = Object.fromEntries(donnees.clients.map((client) => [client.id,client])); exporterCSV("ventes.csv", [["Date","Pièce","Client","Prix de vente","Coût estimé","Bénéfice"], ...donnees.ventes.map((vente) => [vente.dateVente,pieces[vente.pieceId]?.nom || "Pièce introuvable",clients[vente.clientId]?.nom || "Client introuvable",vente.prixVente,vente.cout,vente.benefice])]); })}>Exporter les ventes CSV</button></div>{!donnees.ventes.length ? <p className="aide">Aucune vente enregistrée.</p> : <div className="table-defilante"><table><thead><tr><th>Date</th><th>Pièce</th><th>Client</th><th>Vente</th><th>Coût estimé</th><th>Bénéfice</th></tr></thead><tbody>{[...donnees.ventes].reverse().map((vente) => { const piece = donnees.pieces.find((p) => p.id === vente.pieceId); const client = donnees.clients.find((c) => c.id === vente.clientId); return <tr key={vente.id}><td>{new Date(vente.dateVente).toLocaleDateString("fr-FR")}</td><td>{piece?.nom || "Pièce introuvable"}</td><td>{client?.nom || "Client introuvable"}</td><td>{euro(vente.prixVente)}</td><td>{euro(vente.cout)}</td><td>{euro(vente.benefice)}</td></tr>; })}</tbody></table></div>}</section>
      <section className="panneau sauvegarde"><div><h3>Restaurer une sauvegarde</h3><p className="aide">L’import remplace les données actuellement stockées dans ce navigateur.</p></div><label className="bouton secondaire bouton-fichier">Importer un fichier JSON<input type="file" accept="application/json,.json" onChange={importerJSON}/></label></section>
    </section>
    <footer className="pied-page"><a className="marque" href="#accueil"><span className="marque-icone">M</span><span>MIMO<span className="marque-accent">CAR</span><small>PIÈCES AUTO</small></span></a><p>Pièces auto de réemploi · Mimo Car</p><a href="#accueil">Retour en haut ↑</a></footer>
  </main>;
}
