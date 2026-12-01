export default function BackupSection({ onImport }) {
  return (
    <section id="sauvegarde" className="panneau sauvegarde">
      <div>
        <h2>Restaurer une sauvegarde</h2>
        <p className="aide">Fichier limité à 5 Mo, intégralement validé avant remplacement des données locales.</p>
      </div>
      <label className="bouton secondaire bouton-fichier">
        Importer un JSON
        <input type="file" accept="application/json,.json" onChange={onImport} />
      </label>
    </section>
  );
}
