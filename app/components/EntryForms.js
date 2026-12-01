export default function EntryForms({ epaves, piecesEnStock, euro, onAddEpave, onAddPiece, onSell }) {
  return (
    <section id="saisie" className="grille-formulaires">
      <article className="panneau">
        <h2>Ajouter une épave</h2>
        <form onSubmit={onAddEpave} className="formulaire">
          <label>Marque<input name="marque" maxLength="80" required /></label>
          <label>Modèle<input name="modele" maxLength="100" required /></label>
          <label>Année<input name="annee" type="number" min="1900" max="2100" /></label>
          <label>Prix d’achat (€)<input name="prixAchat" type="number" min="0" max="1000000000" step="0.01" required /></label>
          <button className="bouton principal" type="submit">Enregistrer l’épave</button>
        </form>
      </article>

      <article className="panneau">
        <h2>Ajouter une pièce</h2>
        {epaves.length === 0 ? (
          <p className="aide">Ajoutez d’abord une épave pour rattacher une pièce.</p>
        ) : (
          <form onSubmit={onAddPiece} className="formulaire">
            <label>Nom de la pièce<input name="nom" maxLength="120" required /></label>
            <label>Épave d’origine>
              <select name="epaveId" required defaultValue="">
                <option value="" disabled>Choisir une épave</option>
                {epaves.map((epave) => (
                  <option key={epave.id} value={epave.id}>
                    {epave.marque} {epave.modele} ({epave.annee || "année inconnue"})
                  </option>
                ))}
              </select>
            </label>
            <label>Prix prévu (€)<input name="prixVente" type="number" min="0" max="1000000000" step="0.01" defaultValue="0" /></label>
            <label>Emplacement<input name="emplacement" maxLength="120" placeholder="Ex. étagère A3" /></label>
            <label>État<input name="etat" maxLength="120" placeholder="Ex. bon état" /></label>
            <label>Lien photo<input name="photoUrl" type="url" maxLength="2048" placeholder="https://" /></label>
            <label>Seuil critique<input name="seuilCritique" type="number" min="0" max="1000000" defaultValue="0" /></label>
            <button className="bouton principal" type="submit">Ajouter au stock</button>
          </form>
        )}
      </article>

      <article className="panneau">
        <h2>Enregistrer une vente</h2>
        {piecesEnStock.length === 0 ? (
          <p className="aide">Aucune pièce n’est actuellement disponible.</p>
        ) : (
          <form onSubmit={onSell} className="formulaire">
            <label>Pièce>
              <select name="pieceId" required defaultValue="">
                <option value="" disabled>Choisir une pièce</option>
                {piecesEnStock.map((piece) => (
                  <option key={piece.id} value={piece.id}>
                    {piece.nom} — {euro(piece.prixVente)}
                  </option>
                ))}
              </select>
            </label>
            <label>Nom du client<input name="clientNom" maxLength="120" required /></label>
            <label>Courriel<input name="clientEmail" type="email" maxLength="254" /></label>
            <label>Téléphone<input name="clientTelephone" type="tel" maxLength="40" /></label>
            <button className="bouton principal" type="submit">Confirmer la vente</button>
          </form>
        )}
      </article>
    </section>
  );
}
