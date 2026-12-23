export type Estilos = (string | undefined)[];

export const CIERRE = "\u001b[39;22;23;24m";

const COLOR = /\u001b\[([0-9;:]*)m/y;

export function estilosDeLinea(coloreada: string, plana: string): Estilos | undefined {
	const estilos: Estilos = [];
	let texto = "";
	let letra = "";
	let negrita = false;
	let tenue = false;
	let cursiva = false;
	let subrayado = false;
	let abierto: string | undefined;
	const rehacer = () => {
		const partes = [letra, negrita ? "1" : "", tenue ? "2" : "", cursiva ? "3" : "", subrayado ? "4" : ""].filter(Boolean);
		abierto = partes.length ? `\u001b[${partes.join(";")}m` : undefined;
	};
	for (let i = 0; i < coloreada.length; ) {
		COLOR.lastIndex = i;
		const m = COLOR.exec(coloreada);
		if (m) {
			const p = (m[1] ?? "").split(/[;:]/);
			for (let k = 0; k < p.length; k++) {
				const c = p[k] === "" ? 0 : Number(p[k]);
				if (c === 0) { letra = ""; negrita = tenue = cursiva = subrayado = false; }
				else if (c === 1) negrita = true;
				else if (c === 2) tenue = true;
				else if (c === 22) negrita = tenue = false;
				else if (c === 3) cursiva = true;
				else if (c === 23) cursiva = false;
				else if (c === 4) subrayado = true;
				else if (c === 24) subrayado = false;
				else if (c === 39) letra = "";
				else if (c === 38 || c === 48) {
					const largo = p[k + 1] === "2" ? 4 : p[k + 1] === "5" ? 2 : 0;
					if (c === 38) letra = p.slice(k, k + 1 + largo).join(";");
					k += largo;
				}
			}
			rehacer();
			i = COLOR.lastIndex;
			continue;
		}
		if (coloreada[i] === "\u001b") return undefined;
		texto += coloreada[i];
		estilos.push(abierto);
		i++;
	}
	return texto === plana ? estilos : undefined;
}

export function lineasQueSiguen(antes: readonly string[], ahora: readonly string[]): number[] {
	const r: number[] = new Array(ahora.length).fill(-1);
	let arriba = 0;
	while (arriba < antes.length && arriba < ahora.length && antes[arriba] === ahora[arriba]) {
		r[arriba] = arriba;
		arriba++;
	}
	let abajo = 0;
	while (abajo < antes.length - arriba && abajo < ahora.length - arriba && antes[antes.length - 1 - abajo] === ahora[ahora.length - 1 - abajo]) {
		r[ahora.length - 1 - abajo] = antes.length - 1 - abajo;
		abajo++;
	}
	return r;
}
