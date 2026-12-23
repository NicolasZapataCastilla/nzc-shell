import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const MARCA = "__NZC_INICIO__";
const FONDO = "fondo-ventanas.png";
const PLANTILLA = join(AQUI, "organizacion-agentica.json");

export const GUID_DEL_PERFIL = "{b1397b5e-5baf-5d01-8f83-69ba80a084c3}";

function escribirSeguro(ruta, texto) {
	mkdirSync(dirname(ruta), { recursive: true });
	const temporal = `${ruta}.nzc-${process.pid}`;
	writeFileSync(temporal, texto);
	renameSync(temporal, ruta);
}

function copiarSiCambia(origen, destino) {
	if (existsSync(destino) && statSync(destino).size === statSync(origen).size && readFileSync(destino).equals(readFileSync(origen))) return false;
	mkdirSync(dirname(destino), { recursive: true });
	copyFileSync(origen, destino);
	return true;
}

export const INICIO_DE_ESTA_CARPETA = join(AQUI, "iniciar.ps1");

export function perfilDelEntorno({ inicio = INICIO_DE_ESTA_CARPETA, letra }) {
	const ruta = resolve(inicio).replace(/['\u2018\u2019\u201A\u201B]/g, "$&$&");
	const texto = readFileSync(PLANTILLA, "utf8").replaceAll(MARCA, JSON.stringify(ruta).slice(1, -1));
	const plantilla = JSON.parse(texto);
	return { ...plantilla, profiles: plantilla.profiles.map((p) => ({ ...p, font: { ...p.font, face: letra } })) };
}

export function escribirFragmento(carpeta, { inicio = INICIO_DE_ESTA_CARPETA, letra }) {
	const texto = `${JSON.stringify(perfilDelEntorno({ inicio, letra }), null, 2)}\n`;
	const archivo = join(carpeta, "organizacion-agentica.json");
	const fondo = copiarSiCambia(join(AQUI, FONDO), join(carpeta, FONDO));
	if (existsSync(archivo) && readFileSync(archivo, "utf8") === texto && !fondo) return `ya estaba en ${carpeta}`;
	escribirSeguro(archivo, texto);
	return `escrito en ${carpeta}`;
}

export function ajustesDelPortatil(existente, fragmento, fondo) {
	const perfil = { ...fragmento.profiles[0], backgroundImage: fondo };
	if (!existente) return { defaultProfile: GUID_DEL_PERFIL, launchMode: "maximized", profiles: { defaults: {}, list: [perfil] }, schemes: fragmento.schemes };
	const lista = Array.isArray(existente.profiles?.list) ? existente.profiles.list : [];
	const i = lista.findIndex((p) => String(p?.guid).toLowerCase() === GUID_DEL_PERFIL);
	const nuevaLista = i < 0 ? [...lista, perfil] : lista[i].commandline !== perfil.commandline ? lista.with(i, perfil) : lista;
	const esquemas = Array.isArray(existente.schemes) ? existente.schemes : [];
	const faltan = fragmento.schemes.filter((s) => !esquemas.some((e) => e?.name === s.name));
	if (nuevaLista === lista && !faltan.length) return existente;
	return { ...existente, profiles: { ...existente.profiles, list: nuevaLista }, schemes: [...esquemas, ...faltan] };
}

export function prepararPortatil({ terminal, letra, inicio = INICIO_DE_ESTA_CARPETA }) {
	if (!existsSync(join(terminal, "WindowsTerminal.exe"))) return { ok: false, mensaje: `no está WindowsTerminal.exe en ${terminal}` };
	let cambios = false;
	const portable = join(terminal, ".portable");
	if (!existsSync(portable)) {
		writeFileSync(portable, "");
		cambios = true;
	}
	const letras = existsSync(letra) ? readdirSync(letra).filter((n) => /\.ttf$/i.test(n)) : [];
	for (const n of letras) cambios = copiarSiCambia(join(letra, n), join(terminal, n)) || cambios;
	const carpetaAjustes = join(terminal, "settings");
	const fondo = join(carpetaAjustes, FONDO);
	cambios = copiarSiCambia(join(AQUI, FONDO), fondo) || cambios;
	const archivo = join(carpetaAjustes, "settings.json");
	let existente;
	if (existsSync(archivo)) {
		try {
			existente = JSON.parse(readFileSync(archivo, "utf8"));
		} catch (e) {
			return { ok: true, mensaje: `sus ajustes (${archivo}) no se pudieron leer (${ (e).message}): quedan como están` };
		}
	}
	const nuevos = ajustesDelPortatil(existente, perfilDelEntorno({ inicio, letra: "JetBrains Mono" }), fondo);
	if (nuevos !== existente) {
		escribirSeguro(archivo, `${JSON.stringify(nuevos, null, 2)}\n`);
		cambios = true;
	}
	const sinLetra = letras.length ? "" : " (sin la letra JetBrains Mono: usa la que trae)";
	return { ok: true, mensaje: `${cambios ? "listo" : "ya estaba"} en ${terminal}${sinLetra}` };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const [modo, carpeta, otro, inicio] = process.argv.slice(2);
	if (modo === "fragmento" && carpeta) {
		console.log(escribirFragmento(carpeta, { letra: otro || "Cascadia Mono", inicio }));
	} else if (modo === "portatil" && carpeta && otro) {
		const r = prepararPortatil({ terminal: carpeta, letra: otro, inicio });
		console.log(r.mensaje);
		process.exit(r.ok ? 0 : 1);
	} else {
		console.log("Uso: node perfil.mjs fragmento <carpeta> [letra] [arranque] | portatil <carpeta del portátil> <carpeta de la letra> [arranque]");
		process.exit(2);
	}
}
