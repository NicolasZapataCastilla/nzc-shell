import { visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";

export type Partido = { izquierda: string; derecha: string };

const MINIMO_DEL_TEXTO = 10;

function partir(sangria: string, texto: string, lugar: number): string[] {
	if (visibleWidth(texto) <= lugar) return [sangria + texto];
	return wrapTextWithAnsi(texto, Math.max(1, lugar - 2)).map((parte, i) => (i === 0 ? sangria : sangria + "  ") + parte);
}

export function partirConDerecha(sangria: string, texto: string, derecha: string, ancho: number): Partido[] {
	const margen = visibleWidth(sangria);
	const solo = Math.max(MINIMO_DEL_TEXTO, ancho - margen - 1);
	if (!derecha) return partir(sangria, texto, solo).map((izquierda) => ({ izquierda, derecha: "" }));
	const w = visibleWidth(derecha);
	const junto = ancho - margen - w - 2;
	const palabraMasLarga = Math.max(0, ...texto.split(" ").map((p) => visibleWidth(p)));
	const largo = visibleWidth(texto);
	const cabeJunto = largo <= junto || (largo > solo && palabraMasLarga <= junto - 2);
	if (junto >= MINIMO_DEL_TEXTO && cabeJunto) return partir(sangria, texto, junto).map((izquierda, i) => ({ izquierda, derecha: i === 0 ? derecha : "" }));
	const arriba = partir(sangria, texto, solo).map((izquierda) => ({ izquierda, derecha: "" }));
	if (w <= ancho - 2) return [...arriba, { izquierda: "", derecha }];
	return [...arriba, ...partir(sangria + "  ", derecha, solo - 2).map((izquierda) => ({ izquierda, derecha: "" }))];
}
