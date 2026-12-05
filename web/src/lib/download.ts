/** Guarda un fichero ya descargado (la petición lleva el token; un enlace normal no podría). */
export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Algunos navegadores leen la URL después del clic.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
