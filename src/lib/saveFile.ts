/**
 * Guarda um ficheiro: no iPhone abre a folha de partilha ("Guardar em Ficheiros" / iCloud Drive); senão descarrega.
 * Devolve 'shared' (folha de partilha fechada sem erro: NÃO garante que foi guardado) ou 'downloaded'.
 */
export async function saveFile(name: string, type: string, text: string): Promise<'shared' | 'downloaded'> {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') throw e; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}
