export default function DashboardIndicators({ capital, ca, benefice, marge, vehicles, sales, available, reserved, alerts }) {
  const formatPercent = new Intl.NumberFormat("fr-FR", {
    style: "percent",
    maximumFractionDigits: 1,
  });

  return (
    <>
      <section id="vue-ensemble" className="indicateurs" aria-label="Indicateurs d’activité">
        <article className="carte-indicateur">
          <span>Capital investi</span>
          <strong>{capital}</strong>
          <small>{vehicles} véhicule(s) acquis</small>
        </article>
        <article className="carte-indicateur">
          <span>Chiffre d’affaires</span>
          <strong>{ca}</strong>
          <small>{sales} vente(s) enregistrée(s)</small>
        </article>
        <article className="carte-indicateur">
          <span>Bénéfice brut estimé</span>
          <strong>{benefice}</strong>
          <small>Marge moyenne : {formatPercent.format(marge)}</small>
        </article>
        <article className="carte-indicateur">
          <span>Pièces disponibles</span>
          <strong>{available}</strong>
          <small>{reserved} réservée(s) · {alerts} alerte(s) stock</small>
        </article>
      </section>
      {alerts > 0 && (
        <aside className="alerte-stock" aria-live="polite">
          <strong>À surveiller :</strong> {alerts} pièce(s) sous le seuil critique configuré.
        </aside>
      )}
    </>
  );
}
