const COMENTA_CON_BARRAS = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|go)$/i;
const COMENTA_CON_ALMOHADILLA = /\.(ps1|psm1|sh|bash|py)$/i;
const DOCUMENTO = /\.md$/i;
const LEGAL = /(^|\/)(AVISOS-DE-TERCEROS\.md|LICENSE[^/]*)$/i;
const HEREDADO = /^motor\//i;
const EXCEPCION = /nzc-ignore historia:\s*\S/;
const EXCEPCION_INTERNO = /nzc-ignore interno:\s*\S/;

const MESES = "enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre";
const FAMILIAS = [
	["fecha", new RegExp(String.raw`\b\d{1,2}/\d{1,2}/\d{2,4}\b|\b20\d\d-\d\d-\d\d\b|\b\d{1,2} de (${MESES})\b`, "i")],
	["quién lo pidió o decidió", /\b(lo|la|se) pidi[oó]\b|\ba pedido (del|de la)\b|\b(decisi[oó]n|pedido|idea) del (usuario|fundador|due[nñ]o)\b|\b(el|la) (usuario|fundador|due[nñ]o) (pidi[oó]|quiso|decidi[oó]|eligi[oó]|prefiri[oó]|aprob[oó])\b/i],
	["cómo era antes", /\(antes[,:]|\(antes (se|el|la|los|las|del|un|una)\b|\bantes: |\bantes (era|dec[ií]a|usaba|estaba|ten[ií]a|quedaba|sal[ií]a|mostraba|se cerraba|iba)\b|\bse (prob[oó] y se )?descart[oó]\b|\bse decidi[oó]\b|\b(previously|used to|was changed|was removed)\b/i],
];
const AUTORES_COMUNES = new Set(["entorno", "prueba", "claude", "codex", "deepseek", "github", "action", "actions", "usuario", "bot"]);

const sinTildes = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");
const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function fueraDeComillas(linea, esMarca, { comillas, escapador }) {
	let abierta = "";
	for (let i = 0; i < linea.length; i++) {
		const c = linea[i];
		if (abierta) {
			if (c === escapador) i++;
			else if (c === abierta) abierta = "";
		} else if (comillas.includes(c)) abierta = c;
		else if (esMarca(linea, i)) return i;
	}
	return -1;
}

const ALMOHADILLA = { comillas: "'\"", escapador: "`" };
const BARRAS = { comillas: "'\"`", escapador: "\\" };
const marcaAlmohadilla = (l, i) => l[i] === "#" && (i === 0 ? l[1] !== "!" : /\s/.test(l[i - 1]));
const marcaBarras = (l, i) => l[i] === "/" && (l[i + 1] === "/" || l[i + 1] === "*") && !/[:\\/]/.test(l[i - 1] ?? "");

export function comentarioDe(linea, archivo) {
	if (DOCUMENTO.test(archivo)) return linea.trim();
	if (COMENTA_CON_ALMOHADILLA.test(archivo)) {
		const i = fueraDeComillas(linea, marcaAlmohadilla, ALMOHADILLA);
		return i < 0 ? "" : linea.slice(i + 1).trim();
	}
	if (!COMENTA_CON_BARRAS.test(archivo)) return "";
	const t = linea.trim();
	if (/^\*(\s|\/|$)/.test(t)) return t;
	const i = fueraDeComillas(linea, marcaBarras, BARRAS);
	return i < 0 ? "" : linea.slice(i + 2).trim() || linea.slice(i).trim();
}

const DIRECTIVA_GO = /^go:(build|embed|linkname)\b/;

export function buscarComentarios(diferencia) {
	const hallazgos = [];
	let archivo = "";
	let linea = 0;
	for (const fila of diferencia.split(/\r?\n/)) {
		if (fila.startsWith("+++ ")) archivo = fila.replace(/^\+\+\+ (b\/)?/, "");
		else if (fila.startsWith("@@")) linea = Number(/\+(\d+)/.exec(fila)?.[1] ?? 0);
		else if (fila.startsWith("+")) {
			const texto = fila.slice(1);
			if (!HEREDADO.test(archivo) && !LEGAL.test(archivo) && !DOCUMENTO.test(archivo)) {
				const comentario = comentarioDe(texto, archivo);
				if (comentario && !DIRECTIVA_GO.test(comentario)) hallazgos.push({ archivo, linea, comentario: comentario.slice(0, 140) });
			}
			linea++;
		} else if (fila.startsWith(" ")) linea++;
	}
	return hallazgos;
}

export function patronDeAutores(autores) {
	const palabras = new Set();
	for (const a of autores) {
		for (const p of sinTildes(a).split(/[^A-Za-z]+/)) {
			if (p.length >= 4 && !AUTORES_COMUNES.has(p.toLowerCase())) palabras.add(p.toLowerCase());
		}
	}
	return palabras.size ? new RegExp(`\\b(${[...palabras].map(escapar).join("|")})\\b`, "i") : undefined;
}

export function historiaDe(comentario, autores) {
	const limpio = comentario.replace(/"[^"]*"|“[^”]*”|`[^`]*`|'[^']{3,}'/g, "");
	for (const [nombre, re] of FAMILIAS) if (re.test(limpio) || re.test(sinTildes(limpio))) return nombre;
	if (autores?.test(sinTildes(limpio))) return "quién lo pidió o decidió";
	return undefined;
}

export function buscarHistoria(diferencia, autores) {
	const hallazgos = [];
	let archivo = "";
	let linea = 0;
	let anterior = "";
	for (const fila of diferencia.split(/\r?\n/)) {
		if (fila.startsWith("+++ ")) {
			archivo = fila.replace(/^\+\+\+ (b\/)?/, "");
			anterior = "";
		} else if (fila.startsWith("@@")) {
			linea = Number(/\+(\d+)/.exec(fila)?.[1] ?? 0);
			anterior = "";
		} else if (fila.startsWith("+")) {
			const texto = fila.slice(1);
			const comentario = comentarioDe(texto, archivo);
			if (comentario && !EXCEPCION.test(texto) && !EXCEPCION.test(anterior)) {
				const familia = historiaDe(comentario, autores);
				if (familia) hallazgos.push({ archivo, linea, familia, comentario: comentario.slice(0, 140) });
			}
			anterior = texto;
			linea++;
		} else if (fila.startsWith(" ")) {
			anterior = fila.slice(1);
			linea++;
		}
	}
	return hallazgos;
}

export const tieneComentarios = (archivo, documentos = false) =>
	!LEGAL.test(archivo) && !HEREDADO.test(archivo) && (COMENTA_CON_BARRAS.test(archivo) || COMENTA_CON_ALMOHADILLA.test(archivo) || (documentos && DOCUMENTO.test(archivo)));

export const revisaInterno = (archivo) => !LEGAL.test(archivo) && !HEREDADO.test(archivo);

export function patronInterno(texto) {
	const partes = texto
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l && !l.startsWith("#"));
	return partes.length ? new RegExp(partes.map((p) => `(?:${p})`).join("|"), "i") : undefined;
}

export function buscarInternos(diferencia, patron) {
	const hallazgos = [];
	if (!patron) return hallazgos;
	let archivo = "";
	let linea = 0;
	let anterior = "";
	for (const fila of diferencia.split(/\r?\n/)) {
		if (fila.startsWith("+++ ")) {
			archivo = fila.replace(/^\+\+\+ (b\/)?/, "");
			anterior = "";
		} else if (fila.startsWith("@@")) {
			linea = Number(/\+(\d+)/.exec(fila)?.[1] ?? 0);
			anterior = "";
		} else if (fila.startsWith("+")) {
			const texto = fila.slice(1);
			if (revisaInterno(archivo) && !EXCEPCION_INTERNO.test(texto) && !EXCEPCION_INTERNO.test(anterior)) {
				const m = patron.exec(texto);
				if (m) hallazgos.push({ archivo, linea, termino: m[0], texto: texto.trim().slice(0, 140) });
			}
			anterior = texto;
			linea++;
		} else if (fila.startsWith(" ")) {
			anterior = fila.slice(1);
			linea++;
		}
	}
	return hallazgos;
}
