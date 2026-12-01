export default function InventorySection({
  pieces,
  epaves,
  filteredPieces,
  epavesById,
  alertsById,
  search,
  status,
  epaveFilter,
  sort,
  onSearchChange,
  onStatusChange,
  onEpaveChange,
  onSortChange,
  onExport,
  euro,
}) {
  return (
    <section id="inventaire" className="panneau section-table">
      <div className="titre-section">
        <div>
          <h2>Inventaire</h2>
          <p className="aide">{filteredPieces.length} résultat(s) sur {pieces.length} pièce(s)</p>
        </div>
        <button className="bouton secondaire" type="button" onClick={onExport}>Exporter la vue en CSV</button>
      </div>

      <div className="filtres">
        <label>Rechercher<input type="search" value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder="Pièce, véhicule, emplacement…" /></label>
        <label>Statut>
          <select value={status} onChange={(e) => onStatusChange(e.target.value)}>
            <option value="tous">Tous</option>
            <option value="en stock">En stock</option>
            <option value="réservé">Réservé</option>
            <option value="vendu">Vendu</option>
          </select>
        </label>
        <label>Véhicule>
          <select value={epaveFilter} onChange={(e) => onEpaveChange(e.target.value)}>
            <option value="toutes">Tous les véhicules</option>
            {epaves.map((x) => <option key={x.id} value={x.id}>{x.marque} {x.modele}</option>)}
          </select>
        </label>
        <label>Trier par>
          <select value={sort} onChange={(e) => onSortChange(e.target.value)}>
            <option value="recent">Ajout récent</option>
            <option value="ancien">Ajout ancien</option>
            <option value="nom">Nom</option>
            <option value="prix">Prix décroissant</option>
          </select>
        </label>
      </div>

      {pieces.length === 0 ? (
        <div className="etat-vide"><strong>Votre inventaire est prêt à commencer.</strong><p>Ajoutez une épave puis créez sa première pièce.</p></div>
      ) : filteredPieces.length === 0 ? (
        <p className="etat-vide">Aucune pièce ne correspond à ces filtres. Modifiez votre recherche ou réinitialisez les filtres.</p>
      ) : (
        <div className="table-defilante">
          <table>
            <thead><tr><th>Pièce</th><th>Véhicule d’origine</th><th>Emplacement</th><th>Prix prévu</th><th>Statut</th></tr></thead>
            <tbody>
              {filteredPieces.map((piece) => {
                const epave = epavesById[piece.epaveId];
                const alert = alertsById.has(piece.id);
                return (
                  <tr key={piece.id}>
                    <td>{piece.nom}{alert && <span className="badge badge-alerte">Seuil critique</span>}</td>
                    <td>{epave ? `${epave.marque} ${epave.modele} ${epave.annee || ""}` : "Épave introuvable"}</td>
                    <td>{piece.emplacement || "—"}</td>
                    <td>{euro(piece.prixVente)}</td>
                    <td><span className={`badge statut-${piece.statut.replaceAll(" ", "-")}`}>{piece.statut}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
