export default function NavigationMenu({ open, onClose, onNavigate }) {
  return (
    <>
      <button className="fab-hamburger" onClick={() => onClose(false)} aria-label="Ouvrir le menu">
        <span /><span /><span />
      </button>
      {open && <div className="menu-overlay" onClick={() => onClose(false)} />}
      <aside className={`menu-lateral ${open ? "ouvert" : ""}`}>
        <div className="menu-header">
          <h3>Navigation</h3>
          <button className="bouton-fermer" onClick={() => onClose(false)} aria-label="Fermer le menu">×</button>
        </div>
        <nav className="menu-nav">
          {[
            ["vue-ensemble", "Vue d’ensemble"],
            ["saisie", "Saisie"],
            ["inventaire", "Inventaire"],
            ["ventes", "Ventes"],
            ["sauvegarde", "Sauvegarde"],
          ].map(([id, label]) => (
            <button key={id} onClick={() => onNavigate(id)}>{label}</button>
          ))}
        </nav>
      </aside>
    </>
  );
}
