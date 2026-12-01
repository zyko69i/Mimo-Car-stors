export default function SalesSection({
  sales,
  filteredSales,
  piecesById,
  clientsById,
  period,
  onPeriodChange,
  onExport,
  euro,
  formatDate,
}) {
  return (
    <section id="ventes" className="panneau section-table">
      <div className="titre-section">
        <div>
          <h2>Historique des ventes</h2>
          <p className="aide">{filteredSales.length} vente(s) affichée(s) · coordonnées client exclues des exports</p>
        </div>
        <div className="actions-ligne">
          <label className="filtre-periode">Période>
            <select value={period} onChange={(e) => onPeriodChange(e.target.value)}>
              <option value="toutes">Toutes</option>
              <option value="7">7 derniers jours</option>
              <option value="30">30 derniers jours</option>
            </select>
          </label>
          <button className="bouton secondaire" type="button" onClick={onExport}>Exporter les ventes CSV</button>
        </div>
      </div>

      {sales.length === 0 ? (
        <p className="etat-vide">Aucune vente pour le moment. Les ventes confirmées apparaîtront ici.</p>
      ) : filteredSales.length === 0 ? (
        <p className="etat-vide">Aucune vente sur cette période.</p>
      ) : (
        <div className="table-defilante">
          <table>
            <thead><tr><th>Date</th><th>Pièce</th><th>Client</th><th>Vente</th><th>Coût estimé</th><th>Bénéfice</th></tr></thead>
            <tbody>
              {filteredSales.map((vente) => (
                <tr key={vente.id}>
                  <td>{formatDate(vente.dateVente)}</td>
                  <td>{piecesById[vente.pieceId]?.nom || "Pièce introuvable"}</td>
                  <td>{clientsById[vente.clientId]?.nom || "Client introuvable"}</td>
                  <td>{euro(vente.prixVente)}</td>
                  <td>{euro(vente.cout)}</td>
                  <td>{euro(vente.benefice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
