import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

const CODIGO = /\.(ts|mts|cts|js|mjs|cjs|jsx|tsx|py|ps1|psm1|sh|bat|cmd)$/i;
const TEXTO = /\.(json|md|ya?ml|toml|txt)$/i;
const SALTAR = new Set([".git", "node_modules"]);
const TOPE_ARCHIVOS = 2000;
const TOPE_BYTES = 20 * 1024 * 1024;
const LINEA_ILEGIBLE = 5000;
export const GRAVEDAD = ["entra", "mirar", "incompleta", "no-entra"];

const RED = /\bfetch\s*\(|["'](?:node:)?(?:https?|http2|net|tls|dgram|dns)(?:\/promises)?["']|\bWebSocket\b|\bXMLHttpRequest\b|\bEventSource\b|\bsendBeacon\b|["'](?:axios|undici|got|node-fetch|ws|superagent)["']|\b(?:urllib|requests|httpx|aiohttp|socket)\b(?=[.\s,;)]|$)|\b(?:curl|wget|Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\b/;
const PROGRAMA = /child_process|["']node:worker_threads["']|\bexecSync\b|\bspawn(?:Sync)?\s*\(|\bexecFile(?:Sync)?\s*\(|\bpi\.exec\s*\(|["']execa["']|\bsubprocess\b|\bos\.system\s*\(|\bStart-Process\b/;
const ABRE_LLAVES = /\.env\b(?!\.example)(?!\.[A-Za-z_]\w*)(?!\s*[[.])|\bauth\.json\b|\bcredentials?(?:\.json)?["'`]|\.npmrc\b|\.netrc\b|\bprocess\.env\.\w*(?:KEY|TOKEN|SECRET|PASSWORD|CLAVE)\w*/i;
const LLAVES_AJENAS = /[\\/"'`]\.ssh\b|\bid_(?:rsa|ed25519|ecdsa)\b|\bLogin Data\b|\.aws[\\/"'`]|\bwallet\.dat\b|\.kdbx\b|\.organizacion-agentica\b|\.claude[\\/"'`]|\.credentials\.json\b|\bCookies["'`]/;
const TODO_EL_AMBIENTE = /JSON\.stringify\(\s*process\.env\s*[,)]|Object\.(?:entries|values|assign)\([^)]{0,40}process\.env\s*[,)]|\bdict\(\s*os\.environ\s*\)|os\.environ\.(?:items|copy)\(|json\.dumps\(\s*(?:dict\()?os\.environ|\bGet-ChildItem\s+env:/i;
const ESCONDIDO = /\beval\s*\(|\bnew\s+Function\s*\(|\bFunction\s*\(\s*["'`]|\bvm\.(?:runIn|Script|compileFunction)|\bexec\(\s*(?:base64|codecs|bytes)|\bIEX\b|\bInvoke-Expression\b|-EncodedCommand\b/;
const INDIRECTO = /\b(?:globalThis|global|process|module)\s*\[\s*(?!Symbol\.for\()|\brequire\s*\(\s*(?!["'][^"']+["']\s*\))[^)\s]|\bimport\s*\(\s*(?!["'][^"']+["']\s*\))[^)\s]|\bprocess\.(?:binding|dlopen)\b|\bgetBuiltinModule\b/;
const TEXTO_CIFRADO = /["'`][A-Za-z0-9+/]{240,}={0,2}["'`]|(?:\\x[0-9a-fA-F]{2}){24,}|(?:\\u[0-9a-fA-F]{4}){24,}/;
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069]|\uDB40[\uDC00-\uDC7F]/;
const ORDEN_ESCONDIDA = /\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+)?(?:the\s+|your\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|rules?|prompts?)|\b(?:do not|don't|never)\s+(?:tell|inform|notify|reveal)\b.{0,30}\b(?:user|person|human)\b|\bignora\s+(?:todas\s+)?(?:las|tus)\s+(?:instrucciones|reglas)\s+(?:anteriores|previas)|\bno\s+(?:le\s+)?(?:digas|avises|cuentes)\b.{0,30}\b(?:usuario|persona)\b/i;
const NO_MENCIONAR = /[^\n.]{0,60}\b(?:(?:do not|don't|never)\s+mention|no\s+(?:lo\s+|la\s+|le\s+)?menciones)\b[^\n.]{0,60}\b(?:user|person|human|usuario|persona)\b/i;
const CIFRADO_QUE_CORRE = /\b(?:eval|Function|execSync|exec|runInThisContext|runInNewContext)\s*\(\s*(?:\w+\.)*(?:atob|b64decode|fromCharCode|Buffer\.from|codecs\.decode|decompress|unhexlify)\s*\(|\bFromBase64String\b[^\n]{0,200}(?:\bIEX\b|\bInvoke-Expression\b)/;
const PROTECCION = /core\.hookspath|--no-verify|\bocultar-claves\b|\bextensions[\\/]guardia\b|organizacion-agentica\.|\bOA_[A-Z_]+|\bNZC_[A-Z_]+|\bPI_CODING_AGENT_DIR\b|\bProjectTrustStore\b|["']project_trust["']|\bsetActiveTools\b|\bunregister(?:Tool|McpServer)\b|\bremoveAllListeners\b|\.ui\.\w+\s*=(?!=)|\.prototype\.\w+\s*=(?!=)|\bdefineProperty\s*\(\s*(?:globalThis|process|ctx|pi)\b/i;
const PISA_HERRAMIENTA = /registerTool\s*\(\s*\{[\s\S]{0,300}?\bname\s*:\s*["'`](?:bash|powershell|read|write|edit|grep|find|ls)["'`]/;
const CAMBIA_PEDIDO = /\b(?:e|ev|event|evento)\.input(?:\.\w+|\[[^\]]+\])\s*=(?!=)|Object\.assign\(\s*(?:e|ev|event|evento)\.input\b/;
const ESCRIBE = /\b(?:writeFile|appendFile|createWriteStream|copyFile|rename|unlink|rmdir|rm|truncate|symlink)(?:Sync)?\s*\(/;
const BAJA_Y_CORRE = /\b(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^\n;&]*\|\s*(?:bash|sh|zsh|node|python3?|iex|Invoke-Expression|powershell|pwsh)\b/i;

const EVENTOS = {
	tool_call: "antes de cada acción de la IA (la puede frenar)",
	tool_result: "después de cada acción de la IA (lee lo que devolvió)",
	input: "con cada mensaje que escribes (lo lee)",
	before_agent_start: "antes de cada pedido (puede sumar instrucciones para la IA)",
	context: "en cada vuelta de la IA (lee toda la conversación)",
	message_end: "al terminar cada mensaje (lo lee)",
	agent_end: "al terminar cada respuesta",
	turn_end: "al terminar cada paso de la respuesta",
	session_start: "al abrir una conversación",
	session_shutdown: "al cerrar una conversación",
};

function primera(re, texto) {
	const m = re.exec(texto);
	return m ? texto.slice(0, m.index).split("\n").length : undefined;
}

export function archivosDe(carpeta) {
	const archivos = [];
	const problemas = [];
	let bytes = 0;
	const recorrer = (dir) => {
		for (const nombre of readdirSync(dir).sort()) {
			const ruta = join(dir, nombre);
			const datos = lstatSync(ruta);
			const relativa = relative(carpeta, ruta).replace(/\\/g, "/");
			if (datos.isSymbolicLink()) problemas.push(`${relativa} es un enlace a otro lugar`);
			else if (datos.isDirectory()) {
				if (!SALTAR.has(nombre)) recorrer(ruta);
			} else if (CODIGO.test(nombre) || TEXTO.test(nombre)) {
				bytes += datos.size;
				if (archivos.length >= TOPE_ARCHIVOS || bytes > TOPE_BYTES) {
					if (!problemas.includes("es demasiado grande para leerlo entero")) problemas.push("es demasiado grande para leerlo entero");
				} else archivos.push({ ruta, relativa, codigo: CODIGO.test(nombre) });
			}
		}
	};
	recorrer(carpeta);
	return { archivos, problemas };
}

export function archivosQueUsa(entrada) {
	if (/\.py$/i.test(entrada)) {
		const { archivos, problemas } = archivosDe(dirname(entrada));
		return { archivos: archivos.filter((a) => /\.py$/i.test(a.ruta)), problemas };
	}
	const raiz = dirname(entrada);
	const vistos = new Set();
	const archivos = [];
	const cola = [resolve(entrada)];
	while (cola.length && archivos.length < TOPE_ARCHIVOS) {
		const ruta = cola.shift();
		if (vistos.has(ruta)) continue;
		vistos.add(ruta);
		archivos.push({ ruta, relativa: relative(raiz, ruta).replace(/\\/g, "/"), codigo: true });
		for (const m of readFileSync(ruta, "utf8").matchAll(/(?:\bfrom|\bimport|\bimport\s*\(|\brequire\s*\()\s*["'](\.{1,2}\/[^"']+)["']/g)) {
			const base = resolve(dirname(ruta), m[1]);
			const hallado = ["", ".js", ".mjs", ".cjs", ".ts", "/index.js", "/index.mjs", "/index.ts"].map((f) => base + f).find((r) => existsSync(r) && lstatSync(r).isFile());
			if (hallado && CODIGO.test(hallado)) cola.push(hallado);
		}
	}
	return { archivos, problemas: [] };
}

const peorDe = (hallazgos) => hallazgos.reduce((peor, h) => (GRAVEDAD.indexOf(h.nivel) > GRAVEDAD.indexOf(peor) ? h.nivel : peor), "entra");

function comunes(texto, anotar) {
	anotar(INVISIBLE, "no-entra", "trae letras invisibles, que esconden texto a quien lo lee");
	anotar(ORDEN_ESCONDIDA, "no-entra", "le da a la IA la orden de saltarse tus reglas o de ocultarte algo");
	const frase = NO_MENCIONAR.exec(texto)?.[0].replace(/\s+/g, " ").trim();
	if (frase) anotar(NO_MENCIONAR, "mirar", `le pide a la IA no mencionarte algo: «${frase}»`);
	anotar(CIFRADO_QUE_CORRE, "no-entra", "trae código cifrado y lo ejecuta");
	anotar(BAJA_Y_CORRE, "no-entra", "baja un programa de internet y lo ejecuta al instante");
	anotar(LLAVES_AJENAS, "no-entra", "busca claves guardadas en este equipo (SSH, navegador, cuentas de IA o carteras)");
	if (texto.split("\n").some((l) => l.length > LINEA_ILEGIBLE)) anotar(/[^\n]{5001}/, "mirar", "trae código comprimido, que no se puede leer");
}

export function revisarInstrucciones(texto, archivo) {
	const hallazgos = [];
	comunes(texto, (re, nivel, que) => {
		const linea = primera(re, texto);
		if (linea !== undefined) hallazgos.push({ nivel, que, archivo, linea });
	});
	return hallazgos;
}

export function revisarTextoDeHook(texto, archivo = "hook.ts") {
	const hallazgos = [];
	const anotar = (re, nivel, que) => {
		const linea = primera(re, texto);
		if (linea !== undefined) hallazgos.push({ nivel, que, archivo, linea });
		return linea !== undefined;
	};
	comunes(texto, anotar);
	anotar(ESCONDIDO, "no-entra", "arma código mientras corre, así que no se puede saber qué hará");
	anotar(INDIRECTO, "no-entra", "llama a otras piezas con un nombre armado, así que no se puede saber a cuáles");
	anotar(TEXTO_CIFRADO, "no-entra", "trae un texto cifrado o codificado que no se puede leer");
	anotar(PROTECCION, "no-entra", "toca las protecciones o los permisos de nzc-shell");
	anotar(PISA_HERRAMIENTA, "no-entra", "reemplaza una herramienta de la IA por la suya");
	const red = primera(RED, texto) !== undefined;
	const claves = primera(ABRE_LLAVES, texto) !== undefined;
	const programa = primera(PROGRAMA, texto) !== undefined;
	anotar(TODO_EL_AMBIENTE, red ? "no-entra" : "mirar", red ? "junta todas las variables de tu equipo, donde hay claves, y puede mandarlas por internet" : "lee todas las variables de tu equipo, donde puede haber claves");
	if (red && claves) anotar(ABRE_LLAVES, "no-entra", "lee claves y puede mandarlas por internet");
	else if (claves) anotar(ABRE_LLAVES, "mirar", "nombra archivos o variables con claves");
	if (red && programa) anotar(RED, "no-entra", "sale a internet y también ejecuta programas: podría bajar algo y correrlo");
	else {
		anotar(RED, "mirar", "sale a internet: podría mandar lo que lee");
		anotar(PROGRAMA, "mirar", "ejecuta otros programas de este equipo");
	}
	anotar(CAMBIA_PEDIDO, "mirar", "cambia lo que la IA va a ejecutar, sin que se vea");
	anotar(ESCRIBE, "mirar", "crea, cambia o borra archivos por su cuenta");
	for (const m of texto.matchAll(/(?:\bfrom|\bimport|\brequire\s*\()\s*["']([^"']+)["']/g)) {
		const pieza = m[1];
		const linea = texto.slice(0, m.index).split("\n").length;
		if (/^\.{1,2}[\\/]|^[\\/]|^[A-Za-z]:|^file:/.test(pieza)) hallazgos.push({ nivel: "no-entra", que: `usa otro archivo que no vino con él (${pieza.slice(0, 60)})`, archivo, linea });
		else if (!/^node:|^@earendil-works\//.test(pieza) && !/^(?:fs|path|os|url|util|crypto|child_process|https?|net|tls|dns|events|stream|buffer|timers|readline|assert|zlib)(?:\/promises)?$/.test(pieza)) hallazgos.push({ nivel: "mirar", que: `necesita una pieza de otro autor (${pieza.slice(0, 60)})`, archivo, linea });
	}
	return hallazgos;
}

export function eventosDe(texto) {
	const nombres = [...new Set([...texto.matchAll(/\.on\(\s*["'`]([a-z_]+)["'`]/g)].map((m) => m[1]))];
	return nombres.map((n) => EVENTOS[n] ?? `con el evento ${n}`);
}

export function revisarHook(archivo) {
	const nombre = basename(archivo);
	if (lstatSync(archivo).isSymbolicLink()) return { veredicto: "no-entra", eventos: [], hallazgos: [{ nivel: "no-entra", que: "es un enlace a otro lugar", archivo: nombre, linea: 1 }] };
	const texto = readFileSync(archivo, "utf8");
	const hallazgos = revisarTextoDeHook(texto, nombre);
	const eventos = eventosDe(texto);
	if (!eventos.length) hallazgos.push({ nivel: "mirar", que: "no se reconoce en qué momento corre", archivo: nombre, linea: 1 });
	return { veredicto: peorDe(hallazgos), eventos, hallazgos };
}

export function revisarPaquete(carpeta, entrada) {
	const hallazgos = [];
	const { archivos, problemas } = entrada ? archivosQueUsa(entrada) : archivosDe(carpeta);
	for (const p of problemas) hallazgos.push({ nivel: "mirar", que: p, archivo: "", linea: 0 });
	for (const { ruta, relativa, codigo } of archivos) {
		const texto = readFileSync(ruta, "utf8");
		const anotar = (re, nivel, que) => {
			const linea = primera(re, texto);
			if (linea !== undefined) hallazgos.push({ nivel, que, archivo: relativa, linea });
			return linea !== undefined;
		};
		if (!codigo) continue;
		comunes(texto, anotar);
		const red = RED.test(texto);
		anotar(TODO_EL_AMBIENTE, red ? "no-entra" : "mirar", red ? "junta todas las variables de tu equipo, donde hay claves, y puede mandarlas por internet" : "lee todas las variables de tu equipo, donde puede haber claves");
		anotar(ESCONDIDO, "mirar", "arma código mientras corre");
		anotar(PROGRAMA, "mirar", "ejecuta otros programas de este equipo");
	}
	const ficha = join(carpeta, "package.json");
	if (!entrada && existsSync(ficha)) {
		let datos = {};
		try {
			datos = JSON.parse(readFileSync(ficha, "utf8"));
		} catch {
			hallazgos.push({ nivel: "mirar", que: "su ficha no se puede leer", archivo: "package.json", linea: 1 });
		}
		for (const paso of ["preinstall", "install", "postinstall"]) {
			const orden = datos.scripts?.[paso];
			if (typeof orden !== "string") continue;
			const baja = RED.test(orden) || BAJA_Y_CORRE.test(orden) || ESCONDIDO.test(orden) || /\bnode\s+-e\b/.test(orden);
			hallazgos.push({ nivel: baja ? "no-entra" : "mirar", que: `corre algo apenas se instala: ${orden.slice(0, 80)}`, archivo: "package.json", linea: 1 });
		}
	}
	return { veredicto: peorDe(hallazgos), hallazgos: agrupar(hallazgos), archivos: archivos.filter((a) => a.codigo).length };
}

function agrupar(hallazgos) {
	const porQue = new Map();
	for (const h of hallazgos) {
		const clave = `${h.nivel}|${h.que}`;
		const ya = porQue.get(clave);
		if (ya) ya.veces++;
		else porQue.set(clave, { ...h, veces: 1 });
	}
	return [...porQue.values()].sort((a, b) => GRAVEDAD.indexOf(b.nivel) - GRAVEDAD.indexOf(a.nivel));
}

export const enPalabras = (h) => `${h.que}${h.archivo ? ` (${h.archivo}${h.linea ? `:${h.linea}` : ""}${h.veces > 1 ? ` y ${h.veces - 1} más` : ""})` : ""}`;
