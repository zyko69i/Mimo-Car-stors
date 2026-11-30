function telecharger(nomFichier, blob) {
  if (typeof window === "undefined") throw new Error("L’export doit être lancé depuis un navigateur.");
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nomFichier;
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function exporterCSV(nomFichier, lignes) {
  if (!Array.isArray(lignes) || lignes.some((ligne) => !Array.isArray(ligne))) throw new Error("Les données CSV doivent être un tableau de lignes.");
  const echapper = (valeur) => `"${String(valeur ?? "").replaceAll('"', '""')}"`;
  const contenu = "\uFEFF" + lignes.map((ligne) => ligne.map(echapper).join(";")).join("\r\n");
  telecharger(nomFichier, new Blob([contenu], { type: "text/csv;charset=utf-8" }));
}

export function exporterSauvegardeJSON(donnees) {
  for (const cle of ["epaves", "pieces", "ventes", "clients"]) if (!Array.isArray(donnees?.[cle])) throw new Error(`Données manquantes ou invalides : ${cle}.`);
  const contenu = JSON.stringify({ version: 1, exporteLe: new Date().toISOString(), ...donnees }, null, 2);
  telecharger("mimouni-car-store-sauvegarde.json", new Blob([contenu], { type: "application/json;charset=utf-8" }));
}
