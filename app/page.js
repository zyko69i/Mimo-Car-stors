"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { chargerDonnees, sauvegarderDonnees, CLE_STOCKAGE, ID_ONGLET, estimerTailleStockage, SEUIL_AVERTISSEMENT_OCTETS, demanderStockagePersistant, obtenirQuotaStockage } from "../data/storage";
import { validerEtat } from "../core/validation";
import { creerEpave } from "../core/epaves";
import { creerPiece } from "../core/pieces";
import { vendrePiece } from "../ventes/ventes";
import { calculerIndicateursFinanciers } from "../core/finance";
import { creerDepense, CATEGORIES_DEPENSES } from "../core/depenses";
import { exporterCSV, exporterSauvegardeJSON, exporterPDFVehicules, exporterPDFPieces, exporterPDFFichePiece, LIMITE_SAUVEGARDE_OCTETS } from "../core/export";

const VIDE = { epaves: [], pieces: [], ventes: [], clients: [], depenses: [] };
const CATEGORIES_PIECES = {
  "Moteur": ["Bloc moteur", "Culasse", "Turbo", "Injection", "Admission", "Accessoires moteur"],
  "Boîte et transmission": ["Boîte de vitesses", "Embrayage", "Cardan", "Pont et différentiel"],
  "Carrosserie": ["Capot", "Portière", "Aile", "Pare-chocs", "Hayon et coffre", "Rétroviseur"],
  "Électricité et électronique": ["Alternateur", "Démarreur", "Calculateur", "Faisceau", "Capteur"],
  "Freinage": ["Étrier", "Disque", "Étrier et plaquette", "Maître-cylindre", "ABS"],
  "Suspension et direction": ["Amortisseur", "Triangle", "Rotule", "Crémaillère", "Moyeu"],
  "Refroidissement et climatisation": ["Radiateur", "Ventilateur", "Compresseur de climatisation", "Condenseur"],
  "Échappement": ["Collecteur", "Catalyseur", "FAP", "Silencieux"],
  "Habitacle et intérieur": ["Siège", "Tableau de bord", "Écran et autoradio", "Lève-vitre", "Commande"],
  "Roues et pneumatiques": ["Jante", "Roue complète", "Pneu"],
  "Éclairage": ["Phare", "Feu arrière", "Clignotant", "Éclairage intérieur"],
  "Divers": ["Autre pièce"]
};
const EURO = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const euro = (value) => EURO.format(Number(value) || 0);
const dateLisible = (value) => { const d = new Date(value); return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("fr-FR"); };
const pourcentage = (value) => new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 }).format(Number(value) || 0);

function GraphiqueFinancier({ donnees }) {
  const valeurs = donnees.flatMap((ligne) => [ligne.revenu, ligne.benefice]);
  const minimum = Math.min(0, ...valeurs);
  const maximum = Math.max(1, ...valeurs);
  const amplitude = maximum - minimum || 1;
  const x = (index) => donnees.length <= 1 ? 380 : 48 + index * (664 / (donnees.length - 1));
  const y = (value) => 151 - ((value - minimum) / amplitude) * 112;
  const pointsCA = donnees.map((ligne, index) => x(index) + "," + y(ligne.revenu)).join(" ");
  const pointsBenefice = donnees.map((ligne, index) => x(index) + "," + y(ligne.benefice)).join(" ");
  return <svg className="finance-graphique" viewBox="0 0 760 194" role="img" aria-label="Évolution mensuelle du chiffre d’affaires et du bénéfice brut">
    {[39, 76, 113, 150].map((niveau) => <line key={niveau} x1="42" x2="720" y1={niveau} y2={niveau} className="finance-grille" />)}
    <polyline points={pointsCA} className="finance-ligne-ca" />
    <polyline points={pointsBenefice} className="finance-ligne-benefice" />
    {donnees.map((ligne, index) => <g key={ligne.cle}><circle cx={x(index)} cy={y(ligne.revenu)} r="3.5" className="finance-point-ca"><title>{ligne.libelle} · CA {euro(ligne.revenu)}</title></circle><circle cx={x(index)} cy={y(ligne.benefice)} r="3" className="finance-point-benefice"><title>{ligne.libelle} · bénéfice {euro(ligne.benefice)}</title></circle><text x={x(index)} y="181" textAnchor="middle" className="finance-label-mois">{ligne.libelle}</text></g>)}
  </svg>;
}


export default function PageAccueil() {
  const [donnees, setDonnees] = useState(VIDE);
  const [pret, setPret] = useState(false);
  const [erreur, setErreur] = useState("");
  const [chargementErreur, setChargementErreur] = useState(false);
  const [sauvegarde, setSauvegarde] = useState("Chargement…");
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("tous");
  const [filtreEpave, setFiltreEpave] = useState("toutes");
  const [tri, setTri] = useState("recent");
  const [periode, setPeriode] = useState("toutes");
  const [periodeFinance, setPeriodeFinance] = useState("6");
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuVisible, setMenuVisible] = useState(true);
  const [vueActive, setVueActive] = useState("accueil");
  const [categoriePiece, setCategoriePiece] = useState("Moteur");
  const [vehiculeSelectionneId, setVehiculeSelectionneId] = useState(null);
  const [pieceSelectionneeId, setPieceSelectionneeId] = useState(null);
  const [conflitStockage, setConflitStockage] = useState(false);
  const [stockagePersistant, setStockagePersistant] = useState(null);
  const [quotaStockage, setQuotaStockage] = useState(null);
  const [depenseEnEdition, setDepenseEnEdition] = useState(null);
  const [venteEnEdition, setVenteEnEdition] = useState(null);
  const donneesRef = useRef(donnees);

  useEffect(() => {
    const detecterModificationExterne = (event) => {
      if (event.key === CLE_STOCKAGE || event.key === null) {
        setConflitStockage(true);
        setSauvegarde("Modification dans un autre onglet");
      }
    };
    window.addEventListener("storage", detecterModificationExterne);
    let canal;
    try {
      canal = new BroadcastChannel("mimouni-car-store-stockage");
      canal.onmessage = (event) => { if (event.data?.cle === CLE_STOCKAGE && event.data?.onglet !== ID_ONGLET) detecterModificationExterne({ key: CLE_STOCKAGE }); };
    } catch { /* Le navigateur peut ne pas prendre en charge BroadcastChannel. */ }
    return () => { window.removeEventListener("storage", detecterModificationExterne); canal?.close(); };
  }, []);

  useEffect(() => {
    let dernierScroll = window.scrollY;
    let animationEnCours = false;
    const suivreDefilement = () => {
      if (animationEnCours) return;
      animationEnCours = true;
      window.requestAnimationFrame(() => {
        const actuel = window.scrollY;
        const ecart = actuel - dernierScroll;
        if (menuOpen || actuel < 80 || ecart < -4) setMenuVisible(true);
        else if (ecart > 5 && actuel > 140) setMenuVisible(false);
        dernierScroll = actuel;
        animationEnCours = false;
      });
    };
    window.addEventListener("scroll", suivreDefilement, { passive: true });
    return () => window.removeEventListener("scroll", suivreDefilement);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const fermerAvecEchap = (event) => { if (event.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", fermerAvecEchap);
    return () => window.removeEventListener("keydown", fermerAvecEchap);
  }, [menuOpen]);

  async function rechargerDonnees() {
    setPret(false);
    setChargementErreur(false);
    setErreur("");
    setSauvegarde("Chargement…");
    try {
      const etat = await chargerDonnees();
      setDonnees(etat);
      setSauvegarde("Données chargées");
    } catch (e) {
      setErreur(e.message || "Le chargement a échoué.");
      setChargementErreur(true);
      setSauvegarde("Chargement impossible");
    } finally {
      setPret(true);
    }
  }

  useEffect(() => {
    demanderStockagePersistant().then(setStockagePersistant);
  }, []);

  useEffect(() => {
    let actif = true;
    obtenirQuotaStockage().then((quota) => { if (actif) setQuotaStockage(quota); });
    return () => { actif = false; };
  }, [donnees]);

  useEffect(() => {
    let actif = true;
    chargerDonnees().then((etat) => { if (actif) { setDonnees(etat); setSauvegarde("Données chargées"); } })
      .catch((e) => { if (actif) { setErreur(e.message || "Le chargement a échoué."); setChargementErreur(true); setSauvegarde("Chargement impossible"); } })
      .finally(() => { if (actif) setPret(true); });
    return () => { actif = false; };
  }, []);

  useEffect(() => { donneesRef.current = donnees; }, [donnees]);

  useEffect(() => {
    if (!pret || chargementErreur || conflitStockage) return;
    setSauvegarde("Sauvegarde en cours…");
    const timer = setTimeout(() => sauvegarderDonnees(donnees).then(() => setSauvegarde(`Enregistré à ${new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`)).catch((e) => { setErreur(e.message || "La sauvegarde a échoué."); setSauvegarde("Échec de sauvegarde"); }), 100);
    return () => clearTimeout(timer);
  }, [donnees, pret, chargementErreur, conflitStockage]);

  useEffect(() => {
    if (!pret || chargementErreur || conflitStockage) return;
    const viderSauvegarde = () => {
      if (document.visibilityState === "hidden") sauvegarderDonnees(donneesRef.current).catch(() => {});
    };
    const avantFermeture = () => { sauvegarderDonnees(donneesRef.current).catch(() => {}); };
    document.addEventListener("visibilitychange", viderSauvegarde);
    window.addEventListener("pagehide", avantFermeture);
    return () => {
      document.removeEventListener("visibilitychange", viderSauvegarde);
      window.removeEventListener("pagehide", avantFermeture);
    };
  }, [pret, chargementErreur, conflitStockage]);

  function executer(action, succes) {
    setErreur("");
    try { action(); if (succes) setSauvegarde(succes); }
    catch (e) { setErreur(e.message || "Une erreur est survenue."); }
  }
  async function lirePhotos(form, prefixe, maximum) {
    const fichiers = Array.from({ length: maximum }, (_, i) => form.elements.namedItem(`${prefixe}${i + 1}`)?.files?.[0]).filter(Boolean);
    return Promise.all(fichiers.map((fichier) => new Promise((resolve, reject) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(fichier.type)) return reject(new Error("Format photo accepté : JPG, PNG ou WEBP."));
      if (fichier.size > 2 * 1024 * 1024) return reject(new Error("Chaque photo doit peser 2 Mo maximum."));
      const lecteur = new FileReader();
      lecteur.onload = () => resolve(lecteur.result);
      lecteur.onerror = () => reject(new Error("Lecture d’une photo impossible."));
      lecteur.readAsDataURL(fichier);
    })));
  }
  async function ajouterEpave(e) {
    e.preventDefault(); const form = e.currentTarget; const valeurs = new FormData(form);
    try { const photos = await lirePhotos(form, "photoVehicule", 6); const epave = creerEpave({ marque: valeurs.get("marque"), modele: valeurs.get("modele"), annee: valeurs.get("annee"), prixAchat: valeurs.get("prixAchat"), immatriculation: valeurs.get("immatriculation"), vin: valeurs.get("vin"), motorisation: valeurs.get("motorisation"), carburant: valeurs.get("carburant"), boite: valeurs.get("boite"), kilometrage: valeurs.get("kilometrage"), photos }); setDonnees((etat) => ({ ...etat, epaves: [...etat.epaves, epave] })); form.reset(); setErreur(""); }
    catch (error) { setErreur(error.message || "Vérifiez les champs saisis."); }
  }
  async function ajouterPiece(e) {
    e.preventDefault(); const form = e.currentTarget; const valeurs = new FormData(form);
    try { const photos = await lirePhotos(form, "photoPiece", 4); const piece = creerPiece({ nom: valeurs.get("nom"), epaveId: valeurs.get("epaveId"), prixVente: valeurs.get("prixVente"), emplacement: valeurs.get("emplacement"), etat: valeurs.get("etat"), photoUrl: valeurs.get("photoUrl"), seuilCritique: valeurs.get("seuilCritique"), categorie: valeurs.get("categorie"), rubrique: valeurs.get("rubrique"), referenceConstructeur: valeurs.get("referenceConstructeur"), fabricant: valeurs.get("fabricant"), compatibilite: valeurs.get("compatibilite"), notes: valeurs.get("notes"), photos }); if (!donnees.epaves.some((epave) => epave.id === piece.epaveId)) throw new Error("Le véhicule donneur sélectionné est introuvable."); setDonnees((etat) => ({ ...etat, pieces: [...etat.pieces, piece] })); form.reset(); setCategoriePiece("Moteur"); setErreur(""); }
    catch (error) { setErreur(error.message || "Vérifiez les champs saisis."); }
  }
  function enregistrerDepense(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const valeurs = new FormData(form);
    try {
      const depenseCreee = creerDepense({
        date: valeurs.get("date"), categorie: valeurs.get("categorie"), montant: valeurs.get("montant"),
        description: valeurs.get("description"), fournisseur: valeurs.get("fournisseur"), epaveId: valeurs.get("epaveId"),
      });
      if (depenseCreee.epaveId && !donnees.epaves.some((epave) => epave.id === depenseCreee.epaveId)) throw new Error("Le véhicule associé est introuvable.");
      if (depenseEnEdition) {
        const depense = { ...depenseCreee, id: depenseEnEdition.id };
        setDonnees((etat) => ({ ...etat, depenses: (etat.depenses || []).map((ligne) => ligne.id === depense.id ? depense : ligne) }));
        setSauvegarde("Dépense corrigée");
      } else {
        setDonnees((etat) => ({ ...etat, depenses: [...(etat.depenses || []), depenseCreee] }));
      }
      form.reset();
      setDepenseEnEdition(null);
      setErreur("");
    } catch (error) { setErreur(error.message || "Vérifiez les champs de la dépense."); }
  }
  function supprimerDepense(depense) {
    if (!window.confirm(`Supprimer la dépense « ${depense.description} » de ${euro(depense.montant)} ?`)) return;
    setDonnees((etat) => ({ ...etat, depenses: (etat.depenses || []).filter((ligne) => ligne.id !== depense.id) }));
    if (depenseEnEdition?.id === depense.id) setDepenseEnEdition(null);
    setSauvegarde("Dépense supprimée");
  }
  function supprimerPiece(piece) {
    if (piece.statut === "vendu") {
      setErreur("Cette pièce est vendue. Pour conserver l’historique, annulez d’abord la vente.");
      return;
    }
    const ventesLiees = donnees.ventes.filter((vente) => vente.pieceId === piece.id);
    if (ventesLiees.length > 0) {
      setErreur("Cette pièce possède un historique de vente. Elle ne peut pas être supprimée.");
      return;
    }
    if (!window.confirm(`Supprimer la pièce « ${piece.nom} » (${piece.reference || "sans référence"}) ? Cette action supprimera uniquement cette pièce.`)) return;
    const nouvelEtat = {
      ...donnees,
      pieces: donnees.pieces.filter((ligne) => ligne.id !== piece.id),
    };
    try {
      validerEtat(nouvelEtat, { accepterMeta: false });
      setDonnees(nouvelEtat);
      setPieceSelectionneeId(null);
      setSauvegarde("Pièce supprimée");
      setErreur("");
    } catch (error) {
      setErreur(error.message || "Impossible de supprimer cette pièce.");
    }
  }

  function supprimerEpave(epave) {
    const piecesLiees = donnees.pieces.filter((piece) => piece.epaveId === epave.id);
    const depensesLiees = (donnees.depenses || []).filter((depense) => depense.epaveId === epave.id);
    if (piecesLiees.length > 0) {
      setErreur("Ce véhicule possède encore des pièces. Supprimez d’abord les pièces concernées.");
      return;
    }
    if (depensesLiees.length > 0) {
      setErreur("Ce véhicule est lié à des dépenses. Supprimez d’abord les dépenses concernées.");
      return;
    }
    if (!window.confirm(`Supprimer le véhicule donneur « ${epave.marque} ${epave.modele} » ? Cette action supprimera uniquement ce véhicule.`)) return;
    const nouvelEtat = {
      ...donnees,
      epaves: donnees.epaves.filter((ligne) => ligne.id !== epave.id),
    };
    try {
      validerEtat(nouvelEtat, { accepterMeta: false });
      setDonnees(nouvelEtat);
      setVehiculeSelectionneId(null);
      setPieceSelectionneeId(null);
      setSauvegarde("Véhicule supprimé");
      setErreur("");
    } catch (error) {
      setErreur(error.message || "Impossible de supprimer ce véhicule.");
    }
  }
  function corrigerVente(e) {
    e.preventDefault();
    const valeurs = new FormData(e.currentTarget);
    const prixVente = Number(valeurs.get("prixVente"));
    const dateSaisie = String(valeurs.get("dateVente") || "");
    if (!Number.isFinite(prixVente) || prixVente < 0 || prixVente > 1_000_000_000 || Math.round(prixVente * 100) !== prixVente * 100) {
      setErreur("Le prix de vente doit être valide et limité à deux décimales.");
      return;
    }
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateSaisie) || Number.isNaN(Date.parse(dateSaisie + "T12:00:00.000Z"))) {
      setErreur("Choisissez une date de vente valide.");
      return;
    }
    const dateVente = new Date(dateSaisie + "T12:00:00.000Z").toISOString();
    const vente = { ...venteEnEdition, dateVente, prixVente, benefice: Math.round((prixVente - Number(venteEnEdition.cout)) * 100) / 100 };
    const nouvelEtat = {
      ...donnees,
      ventes: donnees.ventes.map((ligne) => ligne.id === vente.id ? vente : ligne),
      pieces: donnees.pieces.map((piece) => piece.id === vente.pieceId ? { ...piece, dateVente } : piece),
    };
    try {
      validerEtat(nouvelEtat, { accepterMeta: false });
      setDonnees(nouvelEtat);
      setVenteEnEdition(null);
      setErreur("");
      setSauvegarde("Vente corrigée");
    } catch (error) { setErreur(error.message || "La correction de la vente est invalide."); }
  }
  function annulerVente(vente) {
    const piece = piecesParId[vente.pieceId];
    if (!window.confirm(`Annuler la vente de « ${piece?.nom || "cette pièce"} » pour ${euro(vente.prixVente)} ? La pièce retournera en stock.`)) return;
    const autresVentesClient = donnees.ventes.some((ligne) => ligne.id !== vente.id && ligne.clientId === vente.clientId);
    const nouvelEtat = {
      ...donnees,
      ventes: donnees.ventes.filter((ligne) => ligne.id !== vente.id),
      pieces: donnees.pieces.map((ligne) => {
        if (ligne.id !== vente.pieceId) return ligne;
        const { dateVente, ...pieceEnStock } = ligne;
        return { ...pieceEnStock, statut: "en stock" };
      }),
      clients: autresVentesClient ? donnees.clients : donnees.clients.filter((client) => client.id !== vente.clientId),
    };
    try {
      validerEtat(nouvelEtat, { accepterMeta: false });
      setDonnees(nouvelEtat);
      if (venteEnEdition?.id === vente.id) setVenteEnEdition(null);
      setErreur("");
      setSauvegarde("Vente annulée · pièce remise en stock");
    } catch (error) { setErreur(error.message || "Impossible d’annuler cette vente."); }
  }
  function enregistrerVente(e) {
    e.preventDefault(); const form = e.currentTarget; const valeurs = new FormData(form);
    try { const nouvelEtat = vendrePiece(donnees, { pieceId: valeurs.get("pieceId"), client: { nom: valeurs.get("clientNom"), email: valeurs.get("clientEmail"), telephone: valeurs.get("clientTelephone") } }); setDonnees(nouvelEtat); form.reset(); setErreur(""); }
    catch (error) { setErreur(error.message || "La vente n’a pas pu être enregistrée."); }
  }
  async function importerJSON(e) {
    const input = e.target; const fichier = input.files?.[0]; if (!fichier) return; setErreur("");
    try {
      if (fichier.size > LIMITE_SAUVEGARDE_OCTETS) throw new Error("La sauvegarde dépasse la limite autorisée de 100 Mo.");
      const parsed = JSON.parse(await fichier.text());
      const valide = validerEtat(parsed);
      if (!window.confirm(`Cette sauvegarde contient ${valide.epaves.length} épave(s), ${valide.pieces.length} pièce(s) et ${valide.ventes.length} vente(s). Elle remplacera toutes les données de ce navigateur. Continuer ?`)) return;
      await sauvegarderDonnees(valide); setDonnees(valide); setChargementErreur(false); setErreur(""); setSauvegarde("Sauvegarde restaurée");
    } catch (error) { setErreur(error.message || "Impossible d’importer cette sauvegarde."); }
    finally { input.value = ""; }
  }

  const tailleStockage = useMemo(() => estimerTailleStockage(donnees), [donnees]);
  const tailleStockageKo = (tailleStockage / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 0 });
  const epavesParId = useMemo(() => Object.fromEntries(donnees.epaves.map((x) => [x.id, x])), [donnees.epaves]);
  const piecesParId = useMemo(() => Object.fromEntries(donnees.pieces.map((x) => [x.id, x])), [donnees.pieces]);
  const clientsParId = useMemo(() => Object.fromEntries(donnees.clients.map((x) => [x.id, x])), [donnees.clients]);
  const piecesEnStock = donnees.pieces.filter((x) => x.statut === "en stock");
  const enAttente = donnees.pieces.filter((x) => x.statut === "réservé").length;
  const stockParEpave = piecesEnStock.reduce((compteur, piece) => {
    compteur.set(piece.epaveId, (compteur.get(piece.epaveId) || 0) + 1);
    return compteur;
  }, new Map());
  const alertesStock = piecesEnStock.filter(
    (piece) => Number(piece.seuilCritique) > 0 && (stockParEpave.get(piece.epaveId) || 0) <= Number(piece.seuilCritique)
  );
  const capital = donnees.epaves.reduce((t, x) => t + Number(x.prixAchat || 0), 0);
  const ca = donnees.ventes.reduce((t, x) => t + Number(x.prixVente || 0), 0);
  const benefice = donnees.ventes.reduce((t, x) => t + Number(x.benefice || 0), 0);
  const marge = ca > 0 ? benefice / ca : 0;
  const finance = useMemo(() => calculerIndicateursFinanciers(donnees, Number(periodeFinance)), [donnees, periodeFinance]);
  const rechercheNormalisee = recherche.trim().toLocaleLowerCase("fr-FR");
  const listePieces = donnees.pieces.filter((piece) => {
    const epave = epavesParId[piece.epaveId] || {};
    const q = rechercheNormalisee;
    const matches = !q || [piece.nom, piece.reference, piece.referenceConstructeur, piece.fabricant, piece.compatibilite, piece.categorie, piece.rubrique, piece.emplacement, epave.marque, epave.modele, epave.immatriculation, epave.vin, epave.motorisation].some((v) => String(v || "").toLocaleLowerCase("fr-FR").includes(q));
    return matches && (filtreStatut === "tous" || piece.statut === filtreStatut) && (filtreEpave === "toutes" || piece.epaveId === filtreEpave);
  }).sort((a, b) => tri === "nom" ? a.nom.localeCompare(b.nom, "fr") : tri === "prix" ? b.prixVente - a.prixVente : tri === "ancien" ? a.dateAjout.localeCompare(b.dateAjout) : b.dateAjout.localeCompare(a.dateAjout));
  const maintenant = new Date();
  const ventesFiltrees = [...donnees.ventes].filter((vente) => {
    if (periode === "toutes") return true;
    const date = new Date(vente.dateVente); if (Number.isNaN(date.getTime())) return false;
    const limite = new Date(maintenant); limite.setDate(limite.getDate() - (periode === "30" ? 30 : 7)); return date >= limite && date <= maintenant;
  }).reverse();

  const scrollTo = (id, vue = "accueil") => {
    setMenuOpen(false);
    if (vue !== "accueil") {
      setVueActive(vue);
      setVehiculeSelectionneId(null);
      setPieceSelectionneeId(null);
      window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
      return;
    }
    const cible = document.getElementById(id);
    const detailsParent = cible?.closest("details");
    if (detailsParent) detailsParent.open = true;
    cible?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  function exporterRapportFinancier() {
    const lignes = [
      ["RAPPORT FINANCIER MIMO CAR"],
      ["Indicateur", "Montant / valeur"],
      ["Chiffre d’affaires cumulé (€)", finance.chiffreAffaires],
      ["Bénéfice brut réalisé (€)", finance.beneficeRealise],
      ["Dépenses enregistrées (€)", finance.totalDepenses],
      ["Résultat net après dépenses (€)", finance.resultatNet],
      ["Coût de revient des ventes (€)", finance.coutRevientVendu],
      ["Marge brute (%)", (finance.tauxMarge * 100).toFixed(2)],
      ["Achats véhicules (€)", finance.capitalAchats],
      ["Valeur de vente du stock (€)", finance.valeurStock],
      ["Coût estimé du stock (€)", finance.coutStockEstime],
      ["Marge potentielle du stock (€)", finance.margePotentielleStock],
      ["Panier moyen (€)", finance.panierMoyen],
      [],
      ["ÉVOLUTION MENSUELLE", "Chiffre d’affaires (€)", "Bénéfice brut (€)", "Nombre de ventes"],
      ...finance.evolution.map((ligne) => [ligne.cle, ligne.revenu, ligne.benefice, ligne.ventes]),
      [],
      ["JOURNAL DES DÉPENSES", "Date", "Catégorie", "Description", "Fournisseur", "Véhicule associé", "Montant (€)"],
      ...(donnees.depenses || []).map((depense) => { const vehicule = epavesParId[depense.epaveId]; return [dateLisible(depense.date), depense.categorie, depense.description, depense.fournisseur, vehicule ? `${vehicule.marque} ${vehicule.modele}` : "Général", depense.montant]; }),
      [],
      ["RENTABILITÉ PAR VÉHICULE", "Véhicule", "Ventes", "Chiffre d’affaires (€)", "Bénéfice brut (€)", "Dépenses directes (€)", "Part des frais généraux (€)", "Résultat net (€)"],
      ...finance.performancesVehicules.map((ligne) => [ligne.nom, ligne.ventes, ligne.revenu, ligne.benefice, ligne.depensesDirectes, ligne.quotePartDepensesGenerales, ligne.resultatNet]),
      [],
      ["JOURNAL DES VENTES", "Pièce", "Référence", "Véhicule donneur", "Prix vente (€)", "Coût réparti (€)", "Bénéfice brut (€)"],
      ...donnees.ventes.map((vente) => {
        const piece = piecesParId[vente.pieceId];
        const epave = piece ? epavesParId[piece.epaveId] : null;
        return [dateLisible(vente.dateVente), piece?.nom || "Pièce inconnue", piece?.reference || "", epave ? epave.marque + " " + epave.modele : "", vente.prixVente, vente.cout, vente.benefice];
      }),
      [],
      ["STOCK DISPONIBLE", "Pièce", "Référence", "Catégorie", "Véhicule donneur", "Prix prévu (€)"],
      ...donnees.pieces.filter((piece) => piece.statut === "en stock").map((piece) => {
        const epave = epavesParId[piece.epaveId];
        return [piece.nom, piece.reference || "", piece.categorie || "", epave ? epave.marque + " " + epave.modele : "", piece.prixVente];
      }),
    ];
    exporterCSV("rapport-financier-mimo-car.csv", lignes);
  }

  if (!pret) return <main className={`conteneur vue-${vueActive}`}><p>Chargement des données…</p></main>;
  if (chargementErreur) return <main className="conteneur"><header className="entete"><div><p className="surtitre">Gestion d’activité</p><h1>Mimouni Car Store</h1><p className="sous-titre">Les données existantes sont conservées tant que l’import d’une sauvegarde valide n’a pas réussi.</p></div></header><p className="message-erreur" role="alert">{erreur}</p><section className="panneau sauvegarde"><div><h2>Récupérer les données</h2><p className="aide">Réessayez le chargement si le problème est temporaire, ou restaurez une sauvegarde JSON valide. Les données locales ne sont pas remplacées sans confirmation.</p></div><div className="actions-ligne"><button className="bouton secondaire" type="button" onClick={rechargerDonnees}>Réessayer</button><label className="bouton secondaire bouton-fichier">Choisir un JSON<input type="file" accept="application/json,.json" onChange={importerJSON} /></label></div></section></main>;

  return <main className={`conteneur vue-${vueActive}`}>
    {/* Bouton hamburger flottant */}
    <button className={`fab-hamburger ${menuVisible || menuOpen ? "" : "masque"}`} onClick={() => setMenuOpen(true)} aria-label="Ouvrir le menu" aria-expanded={menuOpen} aria-controls="menu-navigation">
      <span /><span /><span />
    </button>

    {/* Overlay + Menu latéral */}
    {menuOpen && <div className="menu-overlay" onClick={() => setMenuOpen(false)} />}
    <aside id="menu-navigation" className={`menu-lateral ${menuOpen ? "ouvert" : ""}`} aria-hidden={!menuOpen} inert={!menuOpen}>
      <div className="menu-header">
        <div className="menu-marque"><span className="menu-marque-icone">MC</span><div><h3>Mimo Car</h3><small>ESPACE DE GESTION</small></div></div>
        <button className="bouton-fermer" onClick={() => setMenuOpen(false)} aria-label="Fermer le menu">×</button>
      </div>
      <nav className="menu-nav">
        <button onClick={() => scrollTo("vue-ensemble", "accueil")}>Tableau de bord</button>
        <button onClick={() => scrollTo("saisie", "saisie")}>Nouveau véhicule · pièce · vente</button>
        <button onClick={() => scrollTo("catalogue", "catalogue")}>Vue privée · stock interne</button>
        <button onClick={() => scrollTo("inventaire", "inventaire")}>Inventaire</button>
        <button onClick={() => scrollTo("ventes", "ventes")}>Historique des ventes</button>
        <button onClick={() => scrollTo("finance")}>Finance & comptabilité</button>
        <button onClick={() => scrollTo("journal-depenses")}>Journal des dépenses</button>
        <button onClick={() => scrollTo("sauvegarde", "sauvegarde")}>Restaurer une sauvegarde</button>
      </nav>
    </aside>

    <header className="entete"><div><p className="surtitre">Centre de pilotage · Gestion d’activité</p><h1>Mimouni Car Store</h1><p className="sous-titre">Une vue claire de vos véhicules, pièces et ventes.</p></div><div className="actions-entete"><span className="etat-sauvegarde" role="status">● {sauvegarde}</span><span className="etat-sauvegarde">Données : {tailleStockageKo} Ko · {stockagePersistant === true ? "stockage persistant" : stockagePersistant === false ? "stockage standard" : "vérification du stockage"}</span><button className="bouton secondaire" type="button" onClick={() => executer(() => exporterSauvegardeJSON(donnees))}>Exporter la sauvegarde</button></div></header>

    {erreur && <p className="message-erreur" role="alert">{erreur}</p>}
    {(quotaStockage?.quota && quotaStockage?.utilise !== null ? quotaStockage.utilise / quotaStockage.quota >= 0.85 : tailleStockage >= SEUIL_AVERTISSEMENT_OCTETS) && <aside className="alerte-stock" role="alert"><strong>Espace de stockage navigateur bientôt saturé.</strong> {quotaStockage?.quota ? `Le navigateur indique ${Math.round((quotaStockage.utilise / quotaStockage.quota) * 100)} % de l’espace du site utilisé.` : `Les données de l’application occupent environ ${tailleStockageKo} Ko.`} Exportez une sauvegarde JSON sur un autre support. Aucune donnée ne sera supprimée automatiquement.</aside>}
    {conflitStockage && <aside className="alerte-stock" role="alert"><strong>Autre onglet détecté.</strong> Les données ont changé ailleurs. La sauvegarde automatique est suspendue. Si cet onglet contient des modifications à conserver, exportez d’abord une sauvegarde JSON, puis rechargez la page pour récupérer les dernières données. <button className="bouton secondaire" type="button" onClick={() => window.location.reload()}>Recharger les données</button></aside>}
    <details className="parcours-replie"><summary>Afficher le guide de démarrage</summary><section className="parcours-guidage" aria-labelledby="titre-parcours">
      <div className="parcours-entete">
        <div><p className="surtitre">Guide de démarrage</p><h2 id="titre-parcours">Votre activité, étape par étape</h2><p>Un chemin simple pour organiser votre stock, même lors de votre première utilisation.</p></div>
        <span className="parcours-avancement">{[donnees.epaves.length > 0, donnees.pieces.length > 0, donnees.pieces.length > 0, donnees.ventes.length > 0].filter(Boolean).length}/4 étapes</span>
      </div>
      <div className="etapes-parcours">
        <button type="button" className={donnees.epaves.length ? "etape-parcours terminee" : "etape-parcours"} onClick={() => scrollTo("formulaire-vehicule", "saisie")}><span className="etape-numero">{donnees.epaves.length ? "✓" : "1"}</span><span><strong>Ajouter un véhicule</strong><small>Commencez par créer sa fiche donneur.</small></span><span className="etape-fleche">›</span></button>
        <button type="button" className={donnees.pieces.length ? "etape-parcours terminee" : "etape-parcours"} onClick={() => scrollTo("formulaire-piece", "saisie")}><span className="etape-numero">{donnees.pieces.length ? "✓" : "2"}</span><span><strong>Enregistrer ses pièces</strong><small>Reliez chaque pièce au bon véhicule.</small></span><span className="etape-fleche">›</span></button>
        <button type="button" className={donnees.pieces.length ? "etape-parcours terminee" : "etape-parcours"} onClick={() => scrollTo("catalogue", "catalogue")}><span className="etape-numero">{donnees.pieces.length ? "✓" : "3"}</span><span><strong>Explorer le stock</strong><small>Ouvrez un véhicule puis une pièce.</small></span><span className="etape-fleche">›</span></button>
        <button type="button" className={donnees.ventes.length ? "etape-parcours terminee" : "etape-parcours"} onClick={() => scrollTo("formulaire-vente", "saisie")}><span className="etape-numero">{donnees.ventes.length ? "✓" : "4"}</span><span><strong>Enregistrer une vente</strong><small>La pièce vendue passe dans l’historique.</small></span><span className="etape-fleche">›</span></button>
      </div>
      <details className="conseil-discret"><summary>Un conseil pour bien commencer</summary><p>Vous pouvez remplir les informations complémentaires et ajouter les photos plus tard. Pensez à exporter régulièrement une sauvegarde JSON pour garder une copie de vos données hors du navigateur.</p></details>
    </section></details>
    <section id="vue-ensemble" className="indicateurs" aria-label="Indicateurs essentiels">
      <article className="carte-indicateur"><span>Chiffre d’affaires</span><strong>{euro(finance.chiffreAffaires)}</strong><small>{finance.nombreVentes} vente(s)</small></article>
      <article className="carte-indicateur"><span>Résultat net estimé</span><strong>{euro(finance.resultatNet)}</strong><small>Après dépenses saisies</small></article>
      <article className="carte-indicateur"><span>Pièces disponibles</span><strong>{piecesEnStock.length}</strong><small>{enAttente} réservée(s)</small></article>

    </section>
    <section id="finance" className="finance-terminal" aria-labelledby="titre-finance">
      <div className="finance-entete"><div><p className="finance-surtitre">MIMO CAR · ANALYTICS</p><h2 id="titre-finance">Centre financier</h2><p>Votre activité en un regard, à partir des ventes et acquisitions enregistrées.</p></div>

      </div>
      <details className="finance-details"><summary>Voir les chiffres et analyses détaillés</summary>
      <div className="finance-commandes"><label className="finance-selecteur">Période d’analyse<select value={periodeFinance} onChange={(e) => setPeriodeFinance(e.target.value)}><option value="6">6 derniers mois</option><option value="12">12 derniers mois</option><option value="24">24 derniers mois</option></select></label><button className="finance-export" type="button" onClick={() => executer(() => exporterRapportFinancier(), "Rapport financier exporté")}>↓ Exporter le rapport CSV</button></div>
      <div className="finance-kpis">
        <article className="finance-kpi finance-kpi-principal"><span>Chiffre d’affaires</span><strong>{euro(finance.chiffreAffaires)}</strong><small>{finance.nombreVentes} vente(s)</small><i>CA</i></article>
        <article className="finance-kpi"><span>Résultat net estimé</span><strong className={finance.resultatNet >= 0 ? "finance-positif" : "finance-negatif"}>{euro(finance.resultatNet)}</strong><small>Après dépenses saisies</small></article>
        <article className="finance-kpi"><span>Pièces disponibles</span><strong>{finance.nombrePiecesEnStock}</strong><small>{finance.nombrePiecesReservees} réservée(s)</small></article>
        <article className="finance-kpi"><span>Capital investi</span><strong>{euro(finance.capitalAchats)}</strong><small>{finance.nombreVehicules} véhicule(s)</small></article>
      </div>
      <div className="finance-grille-principale">
        <article className="finance-panel finance-panel-graphique"><div className="finance-panel-entete"><div><span className="finance-surtitre">TENDANCE</span><h3>Revenus & rentabilité</h3><p>Comparaison mensuelle en euros</p></div><span className="finance-live-dot">Données locales</span></div>
          {finance.evolution.some((ligne) => ligne.ventes > 0) ? <GraphiqueFinancier donnees={finance.evolution} /> : <div className="finance-graphique-vide"><span>⌁</span><strong>La courbe apparaîtra avec vos premières ventes</strong><small>Enregistrez une vente pour commencer à suivre votre évolution.</small></div>}
          <div className="finance-legende"><span><i className="legende-ca" /> Chiffre d’affaires</span><span><i className="legende-benefice" /> Bénéfice brut</span></div>
        </article>
        <article className="finance-panel finance-panel-stock"><div className="finance-panel-entete"><div><span className="finance-surtitre">ACTIFS EN STOCK</span><h3>Potentiel du stock</h3><p>Valorisation théorique des pièces disponibles</p></div><span className="finance-icone-stock">▦</span></div>
          <div className="finance-stock-ligne"><span>Prix de vente cumulé</span><strong>{euro(finance.valeurStock)}</strong></div><div className="finance-stock-ligne"><span>Coût d’achat réparti estimé</span><strong>{euro(finance.coutStockEstime)}</strong></div>
          <div className="finance-stock-total"><span>Marge potentielle estimée</span><strong className={finance.margePotentielleStock >= 0 ? "finance-positif" : "finance-negatif"}>{euro(finance.margePotentielleStock)}</strong></div>
          <div className="finance-mini-stats"><div><strong>{finance.nombrePiecesEnStock}</strong><span>Disponibles</span></div><div><strong>{finance.nombrePiecesReservees}</strong><span>Réservées</span></div><div><strong>{finance.panierMoyen.toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}</strong><span>Panier moyen vendu</span></div></div>
        </article>
      </div>
      <div className="finance-grille-secondaire">
        <article className="finance-panel"><div className="finance-panel-entete"><div><span className="finance-surtitre">PERFORMANCE</span><h3>Rentabilité par véhicule</h3><p>Frais directs et part des frais généraux répartis entre les véhicules</p></div></div>
          {finance.performancesVehicules.length ? <div className="finance-liste-performance">{finance.performancesVehicules.slice(0, 5).map((ligne) => <div className="finance-performance-ligne" key={ligne.id}><div><strong>{ligne.nom}</strong><small>{ligne.ventes} vente(s) · CA {euro(ligne.revenu)} · direct {euro(ligne.depensesDirectes)} · frais généraux {euro(ligne.quotePartDepensesGenerales)}</small></div><b className={ligne.resultatNet >= 0 ? "finance-positif" : "finance-negatif"}>{euro(ligne.resultatNet)} net</b></div>)}</div> : <p className="finance-vide">Les performances apparaîtront après vos premières ventes.</p>}
        </article>
        <article className="finance-panel"><div className="finance-panel-entete"><div><span className="finance-surtitre">CATÉGORIES</span><h3>Répartition des ventes</h3><p>Catégories les plus rentables</p></div></div>
          {finance.performancesCategories.length ? <div className="finance-liste-performance">{finance.performancesCategories.slice(0, 5).map((ligne) => <div className="finance-performance-ligne" key={ligne.nom}><div><strong>{ligne.nom}</strong><small>{ligne.ventes} vente(s) · CA {euro(ligne.revenu)}</small></div><b className={ligne.benefice >= 0 ? "finance-positif" : "finance-negatif"}>{euro(ligne.benefice)}</b></div>)}</div> : <p className="finance-vide">Classez vos pièces et enregistrez des ventes pour comparer les catégories.</p>}
        </article>
      </div>
      <article className="finance-panel finance-transactions"><div className="finance-panel-entete"><div><span className="finance-surtitre">JOURNAL</span><h3>Dernières opérations</h3><p>Les six dernières ventes enregistrées</p></div><span className="finance-compteur">{finance.nombreVentes} au total</span></div>
        {finance.ventesRecentes.length ? <div className="finance-table-wrap"><table className="finance-table"><thead><tr><th>Date</th><th>Pièce</th><th>Véhicule donneur</th><th>Vente</th><th>Coût réparti</th><th>Résultat brut</th></tr></thead><tbody>{finance.ventesRecentes.map((vente) => { const piece = piecesParId[vente.pieceId]; const epave = piece ? epavesParId[piece.epaveId] : null; return <tr key={vente.id}><td>{dateLisible(vente.dateVente)}</td><td>{piece?.nom || "Pièce inconnue"}</td><td>{epave ? epave.marque + " " + epave.modele : "—"}</td><td>{euro(vente.prixVente)}</td><td>{euro(vente.cout)}</td><td className={Number(vente.benefice) >= 0 ? "finance-positif" : "finance-negatif"}>{euro(vente.benefice)}</td></tr>; })}</tbody></table></div> : <p className="finance-vide">Aucune opération enregistrée pour le moment.</p>}
      </article>
      <p className="finance-note"><strong>Transparence du calcul :</strong> le résultat net présenté ici correspond au bénéfice brut enregistré sur les ventes moins les dépenses saisies dans ce journal. Le coût des véhicules reste réparti selon la méthode actuelle. La TVA, les charges sociales et fiscales, les impayés et les dates réelles d’encaissement ne sont pas suivis : ce tableau de pilotage ne remplace pas une comptabilité certifiée.</p>
    <section id="journal-depenses" className="finance-panel finance-journal-depenses">
      <div className="finance-panel-entete"><div><span className="finance-surtitre">SUIVI DES CHARGES</span><h3>Journal des dépenses</h3><p>Enregistrez les frais réels pour suivre le résultat de votre activité</p></div><span className="finance-compteur">{finance.nombreDepenses} opération(s)</span></div>
      <div className="finance-depenses-resume">
        <div><span>Total des dépenses</span><strong>{euro(finance.totalDepenses)}</strong></div>
        <div><span>Résultat net calculé</span><strong className={finance.resultatNet >= 0 ? "finance-positif" : "finance-negatif"}>{euro(finance.resultatNet)}</strong></div>
        <div><span>Nombre de dépenses</span><strong>{finance.nombreDepenses}</strong></div>
      </div>
      <form className="finance-form-depense" key={depenseEnEdition?.id || "nouvelle-depense"} onSubmit={enregistrerDepense}>
        <label>Date<input name="date" type="date" defaultValue={depenseEnEdition ? depenseEnEdition.date.slice(0, 10) : new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,10)} required /></label>
        <label>Catégorie<select name="categorie" defaultValue={depenseEnEdition?.categorie || "Transport"}>{CATEGORIES_DEPENSES.map((categorie) => <option key={categorie}>{categorie}</option>)}</select></label>
        <label>Montant TTC (€)<input name="montant" type="number" min="0.01" max="1000000000" step="0.01" defaultValue={depenseEnEdition?.montant ?? ""} placeholder="0,00" required /></label>
        <label>Description<input name="description" maxLength="160" defaultValue={depenseEnEdition?.description || ""} placeholder="Ex. transport du véhicule" required /></label>
        <label>Fournisseur / bénéficiaire<input name="fournisseur" maxLength="120" defaultValue={depenseEnEdition?.fournisseur || ""} placeholder="Nom du prestataire (facultatif)" /></label>
        <label>Véhicule associé<select name="epaveId" defaultValue={depenseEnEdition?.epaveId || ""}><option value="">Dépense générale</option>{donnees.epaves.map((epave) => <option key={epave.id} value={epave.id}>{epave.marque} {epave.modele}</option>)}</select></label>
        <div className="actions-ligne"><button className="bouton principal" type="submit">{depenseEnEdition ? "Enregistrer la correction" : "＋ Enregistrer la dépense"}</button>{depenseEnEdition && <button className="bouton secondaire" type="button" onClick={() => setDepenseEnEdition(null)}>Annuler</button>}</div>
      </form>
      {finance.depensesParCategorie.length > 0 && <div className="finance-categories-depenses"><strong>Répartition par catégorie</strong>{finance.depensesParCategorie.map((ligne) => <div key={ligne.categorie}><span>{ligne.categorie}</span><b>{euro(ligne.montant)}</b></div>)}</div>}
      <div className="finance-table-wrap"><table className="finance-table"><thead><tr><th>Date</th><th>Catégorie</th><th>Description</th><th>Fournisseur</th><th>Véhicule</th><th>Montant</th><th>Actions</th></tr></thead><tbody>
        {(donnees.depenses || []).slice().sort((a,b) => b.date.localeCompare(a.date)).map((depense) => { const vehicule = epavesParId[depense.epaveId]; return <tr key={depense.id}><td>{dateLisible(depense.date)}</td><td>{depense.categorie}</td><td>{depense.description}</td><td>{depense.fournisseur || "—"}</td><td>{vehicule ? vehicule.marque + " " + vehicule.modele : "Général"}</td><td className="finance-negatif">− {euro(depense.montant)}</td><td><div className="actions-ligne"><button className="bouton secondaire" type="button" onClick={() => { setDepenseEnEdition(depense); document.getElementById("journal-depenses")?.scrollIntoView({ behavior: "smooth" }); }}>Modifier</button><button className="bouton secondaire" type="button" onClick={() => supprimerDepense(depense)}>Supprimer</button></div></td></tr>; })}
      </tbody></table>{!(donnees.depenses || []).length && <p className="finance-vide">Aucune dépense enregistrée. Ajoutez vos premiers frais ci-dessus pour obtenir une vision du résultat net.</p>}</div>
      <p className="finance-note">Les dépenses sont conservées uniquement dans ce navigateur et incluses dans la sauvegarde JSON. Saisissez ici les frais qui ne sont pas déjà inclus dans le coût réparti des ventes, afin d’éviter un double comptage. Les montants sont saisis tels quels ; aucune TVA déductible ou récupération fiscale n’est calculée.</p>
    </section></details></section>
    {alertesStock.length > 0 && <aside className="alerte-stock" aria-live="polite"><strong>À surveiller :</strong> {alertesStock.length} pièce(s) sous le seuil critique configuré.</aside>}
    <section id="saisie" className="grille-formulaires">
      <article id="formulaire-vehicule" className="panneau panneau-saisie"><div className="entete-formulaire"><span className="icone-formulaire">01</span><div><h2>Nouveau véhicule donneur</h2><p>Identité du véhicule et galerie photo</p></div></div><p className="astuce-formulaire"><strong>Pour débuter :</strong> marque, modèle et prix d’achat suffisent. Les autres informations sont facultatives et pourront être complétées plus tard.</p><form onSubmit={ajouterEpave} className="formulaire"><div className="grille-champs"><label>Marque<input name="marque" maxLength="80" placeholder="Ex. Renault" required /></label><label>Modèle<input name="modele" maxLength="100" placeholder="Ex. Clio IV" required /></label><label>Année<input name="annee" type="number" min="1900" max="2100" placeholder="Ex. 2017" /></label><label>Immatriculation<input name="immatriculation" maxLength="20" placeholder="Ex. AB-123-CD" /></label><label>Numéro VIN<input name="vin" maxLength="40" placeholder="Numéro de châssis" /></label><label>Motorisation<input name="motorisation" maxLength="80" placeholder="Ex. 1.5 dCi 110 ch" /></label><label>Carburant<select name="carburant" defaultValue=""><option value="">Non renseigné</option><option>Diesel</option><option>Essence</option><option>Hybride</option><option>Électrique</option><option>GPL</option><option>Bioéthanol E85</option></select></label><label>Boîte de vitesses<select name="boite" defaultValue=""><option value="">Non renseignée</option><option>Manuelle</option><option>Automatique</option><option>Robotisée</option><option>CVT</option></select></label><label>Kilométrage<input name="kilometrage" type="number" min="0" max="10000000" step="1" placeholder="Ex. 145000" /></label><label>Prix d’achat (€)<input name="prixAchat" type="number" min="0" max="1000000000" step="0.01" placeholder="0,00" required /></label></div><div className="bloc-photos"><div><strong>Photos du véhicule</strong><small>Jusqu’à 6 photos · JPG, PNG ou WEBP · 2 Mo maximum chacune</small></div><div className="grille-photos">{Array.from({length:6},(_,i)=><label className="champ-photo" key={i}><span>＋</span><b>Photo {i+1}</b><input name={"photoVehicule"+(i+1)} type="file" accept="image/jpeg,image/png,image/webp" /></label>)}</div></div><button className="bouton principal" type="submit">Enregistrer le véhicule donneur</button></form></article>
      <article id="formulaire-piece" className="panneau panneau-saisie"><div className="entete-formulaire"><span className="icone-formulaire">02</span><div><h2>Nouvelle pièce automobile</h2><p>Référencement et classement de la pièce</p></div></div><p className="astuce-formulaire"><strong>À retenir :</strong> choisissez le véhicule donneur avant d’enregistrer la pièce. Sa référence interne unique est créée automatiquement.</p>{donnees.epaves.length === 0 ? <p className="aide">Ajoutez d’abord un véhicule donneur pour rattacher une pièce.</p> : <form onSubmit={ajouterPiece} className="formulaire"><div className="grille-champs"><label>Désignation de la pièce<input name="nom" maxLength="120" placeholder="Ex. Alternateur" required /></label><label>Véhicule donneur<select name="epaveId" required defaultValue=""><option value="" disabled>Choisir un véhicule</option>{donnees.epaves.map((epave) => <option key={epave.id} value={epave.id}>{epave.marque} {epave.modele} ({epave.annee || "année inconnue"})</option>)}</select></label><label>Catégorie<select name="categorie" value={categoriePiece} onChange={(e)=>setCategoriePiece(e.target.value)}>{Object.keys(CATEGORIES_PIECES).map((x)=><option key={x}>{x}</option>)}</select></label><label>Rubrique<select name="rubrique" defaultValue={CATEGORIES_PIECES.Moteur[0]} key={categoriePiece}>{CATEGORIES_PIECES[categoriePiece].map((x)=><option key={x}>{x}</option>)}</select></label><label>Référence constructeur<input name="referenceConstructeur" maxLength="120" placeholder="Référence OEM / fabricant" /></label><label>Fabricant / marque<input name="fabricant" maxLength="120" placeholder="Ex. Bosch, Valeo, Renault" /></label><label>Compatibilité<input name="compatibilite" maxLength="120" placeholder="Ex. Clio IV 1.5 dCi 2013–2018" /></label><label>Prix de vente prévu (€)<input name="prixVente" type="number" min="0" max="1000000000" step="0.01" defaultValue="0" /></label><label>Emplacement de stockage<input name="emplacement" maxLength="120" placeholder="Ex. Rack A · Niveau 2" /></label><label>État de la pièce<select name="etat" defaultValue=""><option value="">Non renseigné</option><option>Neuf</option><option>Très bon état</option><option>Bon état</option><option>État correct</option><option>À contrôler</option><option>Pour pièces</option></select></label><label>Seuil d’alerte<input name="seuilCritique" type="number" min="0" max="1000000" defaultValue="0" /></label></div><label className="champ-notes">Observations / détails<textarea name="notes" maxLength="120" rows="3" placeholder="Détails utiles : défaut, test effectué, particularité…"></textarea></label><div className="bloc-photos"><div><strong>Photos de la pièce</strong><small>Jusqu’à 4 photos · JPG, PNG ou WEBP · 2 Mo maximum chacune</small></div><div className="grille-photos grille-photos-piece">{Array.from({length:4},(_,i)=><label className="champ-photo" key={i}><span>＋</span><b>Photo {i+1}</b><input name={"photoPiece"+(i+1)} type="file" accept="image/jpeg,image/png,image/webp" /></label>)}</div></div><button className="bouton principal" type="submit">Enregistrer la pièce</button></form>}</article>
      <article id="formulaire-vente" className="panneau panneau-vente"><div className="entete-formulaire"><span className="icone-formulaire">03</span><div><h2>Enregistrer une vente</h2><p>Mettre à jour le stock et l’historique</p></div></div><p className="astuce-formulaire">Sélectionnez uniquement une pièce disponible. Vérifiez le nom du client et ses coordonnées avant de confirmer.</p>{piecesEnStock.length === 0 ? <p className="aide">Aucune pièce n’est actuellement disponible.</p> : <form onSubmit={enregistrerVente} className="formulaire"><label>Pièce<select name="pieceId" required defaultValue=""><option value="" disabled>Choisir une pièce</option>{piecesEnStock.map((piece) => { const epave = epavesParId[piece.epaveId]; return <option key={piece.id} value={piece.id}>{piece.nom} — {epave ? epave.marque + " " + epave.modele : "Épave inconnue"} — {euro(piece.prixVente)}</option>; })}</select></label><label>Nom du client<input name="clientNom" maxLength="120" required /></label><label>Courriel<input name="clientEmail" type="email" maxLength="254" /></label><label>Téléphone<input name="clientTelephone" type="tel" maxLength="40" /></label><button className="bouton principal" type="submit">Confirmer la vente</button></form>}</article>
    </section>
    <section id="catalogue" className="catalogue-section">
      <div className="titre-section"><div><p className="surtitre">Vue privée · Stock interne</p><h2>Catalogue des véhicules donneurs</h2><p className="aide">Cliquez sur un véhicule pour ouvrir ses pièces, puis sur une pièce pour consulter sa fiche complète.</p></div><div className="actions-catalogue"><span className="catalogue-compteur">{donnees.epaves.length} véhicule(s) · {donnees.pieces.length} pièce(s)</span><button className="bouton secondaire" type="button" onClick={() => executer(() => exporterPDFVehicules(donnees.epaves, donnees.pieces))}>Télécharger véhicules PDF</button></div></div>
      {donnees.epaves.length === 0 ? <div className="etat-vide"><strong>Aucun véhicule donneur enregistré.</strong><p>Ajoutez un véhicule dans la partie Saisie pour le retrouver ici.</p></div> : <div className="catalogue-grille">{donnees.epaves.map((epave) => {
        const piecesEpave = donnees.pieces.filter((piece) => piece.epaveId === epave.id);
        const premierePhoto = epave.photos?.[0] || piecesEpave.find((piece) => piece.photos?.[0] || piece.photoUrl)?.photos?.[0] || piecesEpave.find((piece) => piece.photoUrl)?.photoUrl;
        return <article className="carte-vehicule carte-vehicule-cliquable" key={epave.id} role="button" tabIndex={0} aria-haspopup="dialog" aria-label={`Ouvrir les pièces de ${epave.marque} ${epave.modele}`} onClick={() => { setVehiculeSelectionneId(epave.id); setPieceSelectionneeId(null); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setVehiculeSelectionneId(epave.id); setPieceSelectionneeId(null); } }}>
          {premierePhoto ? <img className="carte-vehicule-photo" src={premierePhoto} alt={`Photo de ${epave.marque} ${epave.modele}`} loading="lazy" /> : <div className="carte-vehicule-visuel" aria-hidden="true"><span>{epave.marque.slice(0,1).toUpperCase()}</span></div>}{epave.photos?.length > 1 && <div className="mini-galerie">{epave.photos.slice(1).map((photo,i)=><img key={i} src={photo} alt={`Vue ${i+2} de ${epave.marque} ${epave.modele}`} loading="lazy" />)}</div>}
          <div className="carte-vehicule-contenu">
            <div className="carte-vehicule-titre"><div><h3>{epave.marque} {epave.modele}</h3><p>{epave.annee || "Année non renseignée"}{epave.motorisation ? " · " + epave.motorisation : ""}</p></div><div className="actions-ligne"><span className="catalogue-compteur">{piecesEpave.length} pièce(s)</span><button className="bouton secondaire" type="button" onClick={(event) => { event.stopPropagation(); supprimerEpave(epave); }}>Supprimer</button></div></div>
            {(epave.immatriculation || epave.kilometrage !== null && epave.kilometrage !== undefined || epave.carburant || epave.boite || epave.vin) && <div className="details-vehicule">{epave.immatriculation && <span><b>Immat.</b> {epave.immatriculation}</span>}{epave.kilometrage !== null && epave.kilometrage !== undefined && <span><b>Kilométrage</b> {Number(epave.kilometrage).toLocaleString("fr-FR")} km</span>}{epave.carburant && <span><b>Carburant</b> {epave.carburant}</span>}{epave.boite && <span><b>Boîte</b> {epave.boite}</span>}{epave.vin && <span><b>VIN</b> {epave.vin}</span>}</div>}
            {piecesEpave.length === 0 ? <p className="aide">Aucune pièce rattachée à ce véhicule.</p> : <ul className="liste-pieces-vehicule">{piecesEpave.map((piece) => <li key={piece.id}>
              <span className="piece-catalogue-nom">{(piece.photos?.[0] || piece.photoUrl) && <img className="mini-photo-piece" src={piece.photos?.[0] || piece.photoUrl} alt="" loading="lazy" />}{piece.nom}<small>{piece.reference || "Ancienne référence"} · {piece.categorie || "Sans catégorie"}{piece.rubrique ? " / " + piece.rubrique : ""}{piece.referenceConstructeur ? " · OEM " + piece.referenceConstructeur : ""}{piece.fabricant ? " · " + piece.fabricant : ""}{piece.compatibilite ? " · " + piece.compatibilite : ""}{piece.etat ? " · " + piece.etat : ""}</small>{piece.notes && <small className="piece-notes">{piece.notes}</small>}</span>
              <span className="piece-catalogue-details"><strong>{euro(piece.prixVente)}</strong><span className={`badge statut-${piece.statut.replaceAll(" ", "-")}`}>{piece.statut}</span></span>
            </li>)}</ul>}
          </div>
        </article>;
      })}</div>}
    </section>

    {vehiculeSelectionneId && (() => {
      const vehicule = epavesParId[vehiculeSelectionneId];
      if (!vehicule) return null;
      const piecesAssociees = donnees.pieces.filter((piece) => piece.epaveId === vehicule.id);
      return <div className="fenetre-fond" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setVehiculeSelectionneId(null); setPieceSelectionneeId(null); } }}>
        <section className="fenetre-stock" role="dialog" aria-modal="true" aria-labelledby="titre-fenetre-vehicule">
          <div className="fenetre-entete"><div><p className="surtitre">Véhicule donneur</p><h2 id="titre-fenetre-vehicule">{vehicule.marque} {vehicule.modele}</h2><p className="aide">{piecesAssociees.length} pièce(s) rattachée(s) · {vehicule.annee || "Année non renseignée"}</p></div><button className="bouton-fermer-fenetre" type="button" onClick={() => { setVehiculeSelectionneId(null); setPieceSelectionneeId(null); }} aria-label="Fermer">×</button></div>
          <div className="fenetre-corps">
            {piecesAssociees.length === 0 ? <div className="etat-vide"><strong>Aucune pièce pour ce véhicule.</strong><p>Les pièces ajoutées à ce véhicule apparaîtront ici.</p></div> : <div className="grille-vignettes-pieces">{piecesAssociees.map((piece) => <button type="button" className="vignette-piece" key={piece.id} onClick={() => setPieceSelectionneeId(piece.id)}>
              {(piece.photos?.[0] || piece.photoUrl) ? <img src={piece.photos?.[0] || piece.photoUrl} alt={piece.nom} loading="lazy" /> : <span className="vignette-sans-photo">Pièce</span>}
              <span className="vignette-piece-texte"><strong>{piece.nom}</strong><small>{piece.reference || "Sans référence"} · {piece.categorie || "Sans catégorie"}</small><small>{piece.statut} · {euro(piece.prixVente)}</small></span>
            </button>)}</div>}
          </div>
        </section>
      </div>;
    })()}
    {pieceSelectionneeId && (() => {
      const piece = piecesParId[pieceSelectionneeId];
      if (!piece) return null;
      const vehicule = epavesParId[piece.epaveId];
      const photos = piece.photos?.length ? piece.photos : (piece.photoUrl ? [piece.photoUrl] : []);
      return <div className="fenetre-fond fenetre-fond-detail" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPieceSelectionneeId(null); }}>
        <section className="fenetre-stock fenetre-fiche-piece" role="dialog" aria-modal="true" aria-labelledby="titre-fiche-piece">
          <div className="fenetre-entete"><div><p className="surtitre">Fiche détaillée · {piece.reference || "Ancienne référence"}</p><h2 id="titre-fiche-piece">{piece.nom}</h2><p className="aide">{vehicule ? vehicule.marque + " " + vehicule.modele : "Véhicule donneur introuvable"}</p></div><button className="bouton-fermer-fenetre" type="button" onClick={() => setPieceSelectionneeId(null)} aria-label="Fermer">×</button></div>
          <div className="fenetre-corps">
            {photos.length > 0 && <div className="galerie-fiche-piece">{photos.map((photo,index) => <img key={index} src={photo} alt={piece.nom + " - photo " + (index + 1)} />)}</div>}
            <dl className="grille-fiche-piece">
              <div><dt>Référence interne</dt><dd>{piece.reference || "—"}</dd></div><div><dt>Référence constructeur</dt><dd>{piece.referenceConstructeur || "—"}</dd></div>
              <div><dt>Catégorie</dt><dd>{piece.categorie || "—"}</dd></div><div><dt>Rubrique</dt><dd>{piece.rubrique || "—"}</dd></div>
              <div><dt>Fabricant</dt><dd>{piece.fabricant || "—"}</dd></div><div><dt>Compatibilité</dt><dd>{piece.compatibilite || "—"}</dd></div>
              <div><dt>État</dt><dd>{piece.etat || "—"}</dd></div><div><dt>Statut</dt><dd>{piece.statut}</dd></div>
              <div><dt>Emplacement</dt><dd>{piece.emplacement || "—"}</dd></div><div><dt>Prix prévu</dt><dd>{euro(piece.prixVente)}</dd></div>
              <div><dt>Seuil d’alerte</dt><dd>{piece.seuilCritique ?? 0}</dd></div><div><dt>Ajoutée le</dt><dd>{dateLisible(piece.dateAjout)}</dd></div>
            </dl>
            <div className="notes-fiche-piece"><strong>Observations</strong><p>{piece.notes || "Aucune observation renseignée."}</p></div>
            <div className="actions-fiche-piece"><button className="bouton secondaire" type="button" onClick={() => executer(() => exporterPDFFichePiece(piece, vehicule))}>Télécharger la fiche PDF</button><button className="bouton secondaire" type="button" onClick={() => supprimerPiece(piece)}>Supprimer la pièce</button>{vehiculeSelectionneId && <button className="bouton secondaire" type="button" onClick={() => setPieceSelectionneeId(null)}>Retour aux pièces</button>}</div>
          </div>
        </section>
      </div>;
    })()}
    <section id="inventaire" className="panneau section-table"><div className="titre-section"><div><h2>Inventaire</h2><p className="aide">{listePieces.length} résultat(s) sur {donnees.pieces.length} pièce(s)</p></div><div className="actions-ligne"><button className="bouton secondaire" type="button" onClick={() => executer(() => exporterPDFPieces(donnees.pieces, donnees.epaves))}>Télécharger toutes les pièces PDF</button><button className="bouton secondaire" type="button" onClick={() => executer(() => exporterCSV("inventaire.csv", [["Pièce","Marque","Modèle","Année","Statut","Emplacement","Prix prévu"], ...listePieces.map((piece) => { const epave = epavesParId[piece.epaveId] || {}; return [piece.nom,epave.marque,epave.modele,epave.annee,piece.statut,piece.emplacement,piece.prixVente]; })]))}>Exporter la vue en CSV</button></div></div>
      <div className="filtres"><label>Rechercher<input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Pièce, véhicule, emplacement…" /></label><label>Statut<select value={filtreStatut} onChange={(e) => setFiltreStatut(e.target.value)}><option value="tous">Tous</option><option value="en stock">En stock</option><option value="réservé">Réservé</option><option value="vendu">Vendu</option></select></label><label>Véhicule<select value={filtreEpave} onChange={(e) => setFiltreEpave(e.target.value)}><option value="toutes">Tous les véhicules</option>{donnees.epaves.map((x) => <option key={x.id} value={x.id}>{x.marque} {x.modele}</option>)}</select></label><label>Trier par<select value={tri} onChange={(e) => setTri(e.target.value)}><option value="recent">Ajout récent</option><option value="ancien">Ajout ancien</option><option value="nom">Nom</option><option value="prix">Prix décroissant</option></select></label><button className="bouton secondaire bouton-reinitialiser" type="button" onClick={() => { setRecherche(""); setFiltreStatut("tous"); setFiltreEpave("toutes"); setTri("recent"); }}>Réinitialiser</button></div>
      {donnees.pieces.length === 0 ? <div className="etat-vide"><strong>Votre inventaire est prêt à commencer.</strong><p>Ajoutez une épave puis créez sa première pièce.</p></div> : listePieces.length === 0 ? <p className="etat-vide">Aucune pièce ne correspond à ces filtres. Modifiez votre recherche ou réinitialisez les filtres.</p> : <div className="table-defilante table-responsive"><table><thead><tr><th>Référence</th><th>Pièce</th><th>Catégorie</th><th>Véhicule d’origine</th><th>Emplacement</th><th>Prix prévu</th><th>Statut</th><th>Actions</th></tr></thead><tbody>{listePieces.map((piece) => { const epave = epavesParId[piece.epaveId]; const alert = alertesStock.some((x) => x.id === piece.id); return <tr key={piece.id}><td data-label="Référence">{piece.reference || "—"}</td><td data-label="Pièce">{piece.nom}{alert && <span className="badge badge-alerte">Seuil critique</span>}</td><td data-label="Catégorie">{piece.categorie ? `${piece.categorie}${piece.rubrique ? " · " + piece.rubrique : ""}` : "—"}</td><td data-label="Véhicule d’origine">{epave ? `${epave.marque} ${epave.modele} ${epave.annee || ""}` : "Épave introuvable"}</td><td data-label="Emplacement">{piece.emplacement || "—"}</td><td data-label="Prix prévu">{euro(piece.prixVente)}</td><td data-label="Statut"><span className={`badge statut-${piece.statut.replaceAll(" ", "-")}`}>{piece.statut}</span></td><td data-label="Actions"><button className="bouton secondaire" type="button" onClick={() => supprimerPiece(piece)}>Supprimer</button></td></tr>; })}</tbody></table></div>}
    </section>
    <section id="ventes" className="panneau section-table"><div className="titre-section"><div><h2>Historique des ventes</h2><p className="aide">{ventesFiltrees.length} vente(s) affichée(s) · coordonnées client exclues des exports</p></div><div className="actions-ligne"><label className="filtre-periode">Période<select value={periode} onChange={(e) => setPeriode(e.target.value)}><option value="toutes">Toutes</option><option value="7">7 derniers jours</option><option value="30">30 derniers jours</option></select></label><button className="bouton secondaire" type="button" onClick={() => executer(() => exporterCSV("ventes.csv", [["Date","Pièce","Client","Prix de vente","Coût estimé à la vente","Bénéfice"], ...ventesFiltrees.map((vente) => [vente.dateVente,piecesParId[vente.pieceId]?.nom || "Pièce indisponible",vente.clientNom || clientsParId[vente.clientId]?.nom || "Client inconnu",vente.prixVente,vente.cout,vente.benefice])]))}>Exporter les ventes CSV</button></div></div>
      {venteEnEdition && <form className="finance-form-depense" onSubmit={corrigerVente}>
        <strong>Corriger la vente de {piecesParId[venteEnEdition.pieceId]?.nom || "la pièce"}</strong>
        <label>Date de vente<input name="dateVente" type="date" defaultValue={venteEnEdition.dateVente.slice(0, 10)} required /></label>
        <label>Prix de vente (€)<input name="prixVente" type="number" min="0" max="1000000000" step="0.01" defaultValue={venteEnEdition.prixVente} required /></label>
        <div className="actions-ligne"><button className="bouton principal" type="submit">Enregistrer la correction</button><button className="bouton secondaire" type="button" onClick={() => setVenteEnEdition(null)}>Annuler</button></div>
      </form>}
      {donnees.ventes.length === 0 ? <p className="etat-vide">Aucune vente pour le moment. Les ventes confirmées apparaîtront ici.</p> : ventesFiltrees.length === 0 ? <p className="etat-vide">Aucune vente sur cette période.</p> : <div className="table-defilante table-responsive"><table><thead><tr><th>Date</th><th>Pièce</th><th>Client</th><th>Vente</th><th>Coût estimé à la vente</th><th>Bénéfice</th><th>Actions</th></tr></thead><tbody>{ventesFiltrees.map((vente) => <tr key={vente.id}><td data-label="Date">{dateLisible(vente.dateVente)}</td><td data-label="Pièce">{piecesParId[vente.pieceId]?.nom || "Pièce introuvable"}</td><td data-label="Client">{vente.clientNom || clientsParId[vente.clientId]?.nom || "Client introuvable"}</td><td data-label="Vente">{euro(vente.prixVente)}</td><td data-label="Coût estimé à la vente">{euro(vente.cout)}</td><td data-label="Bénéfice">{euro(vente.benefice)}</td><td data-label="Actions"><div className="actions-ligne"><button className="bouton secondaire" type="button" onClick={() => { setVenteEnEdition(vente); document.getElementById("ventes")?.scrollIntoView({ behavior: "smooth" }); }}>Modifier</button><button className="bouton secondaire" type="button" onClick={() => annulerVente(vente)}>Annuler la vente</button></div></td></tr>)}</tbody></table></div>}
    </section>
    <section id="sauvegarde" className="panneau sauvegarde"><div><h2>Restaurer une sauvegarde</h2><p className="aide">Fichier limité à 100 Mo, intégralement validé avant remplacement des données locales.</p></div><label className="bouton secondaire bouton-fichier">Importer un JSON<input type="file" accept="application/json,.json" onChange={importerJSON} /></label></section>
    <footer className="pied-page">Les informations sont conservées dans ce navigateur uniquement. Pour synchroniser plusieurs appareils, une API sécurisée et une base de données seront nécessaires.</footer>
  </main>;
}
