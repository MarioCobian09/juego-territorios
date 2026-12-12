/**
 * Copia un texto al portapapeles. `navigator.clipboard` solo existe en páginas seguras (HTTPS o
 * localhost): al probar desde el celular por `http://192.168.x.x` no está, y se usa el método
 * antiguo (`execCommand`), que sí funciona ahí. Devuelve `false` si ninguno sirve.
 */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // sigue con el método alterno
  }
  const area = document.createElement("textarea");
  area.value = texto;
  area.setAttribute("readonly", "");
  area.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
  document.body.appendChild(area);
  area.select();
  area.setSelectionRange(0, texto.length);
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}
