import { fileURLToPath } from "node:url";
import { AYUDA } from "../config/navegador/mirar.mjs";

export const PROGRAMA = fileURLToPath(new URL("../config/navegador/mirar.mjs", import.meta.url)).replace(/\\/g, "/");

const TIENE_PANTALLA = /\.(?:html?|css|jsx|tsx|vue|svelte|astro)\b|\bp[aá]ginas?\b|\bpantallas?\b|\bscreens?\b|\bweb\b/i;

export const tienePantalla = (texto: string) => TIENE_PANTALLA.test(texto);

export const COMO_MIRAR = `To look at a page or use it: ${AYUDA.replace("node mirar.mjs", `node "${PROGRAMA}"`)}`;

export const COMO_MIRAR_CORTO = `To look at a page or use it like a person, run \`node "${PROGRAMA}"\` (alone, it explains itself). Do not write or install another browser driver.`;
