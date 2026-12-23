import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { borrar } from "../../lib/borrar.ts";
import { borrarCarpeta } from "../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { abrirEntorno } from "./entorno-invisible.mjs";
import { vigilarElEquipo } from "./guarda-del-equipo.mjs";
import { abrirTuberiaFalsa } from "../tuberia-falsa/servidor.mjs";
import { modelosDePi, PROVEEDOR_FALSO } from "../tuberia-falsa/pi-temporal.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const INFORME = join(AQUI, "informe");
const ARCHIVO_RESULTADOS = join(INFORME, "resultados.json");
const REVISAR = join(INFORME, "revisar");
const TOPE_CAMBIOS = 3;

const argumentos = process.argv.slice(2);
const filtros = [];
let cambio;
for (let i = 0; i < argumentos.length; i++) {
	if (argumentos[i] === "--revisar") cambio = argumentos[++i]?.trim();
	else filtros.push(argumentos[i]);
}
if (argumentos.includes("--revisar") && !cambio) {
	console.error('Falta el nombre del cambio: --revisar "Título de la pestaña"');
	process.exit(2);
}

export function repositorio(archivos = {}, nombre = "proyecto") {
	const madre = mkdtempSync(join(tmpdir(), "nzc-pantalla-"));
	const dir = join(madre, nombre);
	mkdirSync(dir);
	const git = (...a) => execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@local", "-c", "core.hooksPath=", ...a], { cwd: dir, encoding: "utf8" });
	git("init", "-q", "-b", "main");
	for (const [ruta, texto] of Object.entries(archivos)) {
		mkdirSync(dirname(join(dir, ruta)), { recursive: true });
		writeFileSync(join(dir, ruta), texto);
	}
	git("add", "-A");
	git("commit", "-q", "-m", "Inicio");
	return { dir, git, borrar: () => borrarCarpeta(madre, { reintentos: 5, espera: 300 }) };
}

const escapar = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");

async function correrEscenario(ruta) {
	const modulo = await import(pathToFileURL(ruta).href);
	const nombre = basename(ruta, ".mjs");
	const capturas = join(INFORME, nombre);
	borrar(capturas, { carpeta: true });
	const comprobaciones = [];
	const comprobar = (descripcion, ok, detalle = "") => {
		comprobaciones.push({ descripcion, ok: !!ok, detalle });
		console.log(`  ${ok ? "✔" : "✖"} ${descripcion}${!ok && detalle ? `\n      ${detalle}` : ""}`);
	};
	console.log(`\n▶ ${nombre}: ${modulo.descripcion}`);
	const revisarElEquipo = vigilarElEquipo();
	const preparado = modulo.preparar({ repositorio });
	let e;
	let tuberia;
	const otras = [];
	const inicio = Date.now();
	try {
		let pi = modulo.diseno || modulo.sinPersona || modulo.persona ? { diseno: modulo.diseno, sinPersona: modulo.sinPersona, persona: modulo.persona } : undefined;
		if (modulo.tuberiaFalsa) {
			const { proveedor = PROVEEDOR_FALSO, modelo = "falsa-alfa", otros = [], catalogo, ...opciones } = modulo.tuberiaFalsa;
			tuberia = await abrirTuberiaFalsa(opciones);
			const modelos = modelosDePi(tuberia.base, proveedor);
			for (const otro of otros) Object.assign(modelos.providers, modelosDePi(tuberia.base, otro).providers);
			catalogo?.(modelos);
			pi = { ...pi, modelos, ajustes: { defaultProvider: proveedor, defaultModel: modelo } };
		}
		e = await abrirEntorno(preparado.dir, { capturas, env: modulo.entorno, pi, ...modulo.abrir });
		const abrirOtra = async (carpeta, env = {}, opciones = {}) => {
			const otra = await abrirEntorno(carpeta, { capturas, env: { ...modulo.entorno, ...env }, pi: pi?.modelos ? { modelos: pi.modelos, ajustes: pi.ajustes } : undefined, ...opciones });
			otras.push(otra);
			return otra;
		};
		await modulo.correr(e, { comprobar, preparado, tuberia, abrirOtra });
		const final = e.pantalla();
		if (final.includes("Memoriam |")) comprobar("La memoria queda conectada al terminar", !/Memoriam \|[^\n]*sin conexión/.test(final) && !final.includes("No se pudo leer la memoria"));
	} catch (error) {
		comprobar("El escenario terminó sin errores", false, String(error?.message ?? error).split("\n")[0]);
		try { e?.capturar("al-fallar"); } catch {  }
	} finally {
		for (const otra of otras) await otra.cerrar();
		await e?.cerrar();
		await tuberia?.cerrar();
		try {
			preparado.borrar?.();
		} catch (error) {
			console.log(`  ⚠ No se pudo borrar la carpeta de prueba (${error?.code ?? error}): queda en la carpeta temporal.`);
		}
		try {
			modulo.limpiar?.();
		} catch {
		}
		const tocados = revisarElEquipo();
		comprobar("La prueba no dejó carpetas temporales en las listas de este equipo", tocados.length === 0, tocados.length ? `Quité lo que sumó en ${tocados.join(" y ")}: el escenario tiene que usar su propia casa (USERPROFILE).` : "");
	}
	return { nombre, descripcion: modulo.descripcion, comprobaciones, segundos: Math.round((Date.now() - inicio) / 1000), capturas };
}

const dos = (n) => String(n).padStart(2, "0");
const fechaLegible = (ms) => {
	const d = new Date(ms);
	return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} a las ${dos(d.getHours())}:${dos(d.getMinutes())} hrs`;
};
const idDeCambio = (ms, texto) => {
	const d = new Date(ms);
	const slug = texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "cambio";
	return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}-${dos(d.getHours())}${dos(d.getMinutes())}-${slug}`;
};

function leerEstado() {
	try {
		const e = JSON.parse(readFileSync(ARCHIVO_RESULTADOS, "utf8"));
		return { escenarios: e.escenarios ?? {}, cambios: Array.isArray(e.cambios) ? e.cambios : [] };
	} catch {
		return { escenarios: {}, cambios: [] };
	}
}

const ENVOLTURA = /<pre class="captura">([\s\S]*)<\/pre><\/body>/;
const fragmento = (texto) => ENVOLTURA.exec(texto)?.[1] ?? texto;
const capturasDe = (carpeta) => (existsSync(carpeta) ? readdirSync(carpeta).filter((n) => n.endsWith(".html") && n !== "index.html").sort() : []);

function bloque(r, { carpeta, titulo = r.nombre, nivel = "h3" } = {}) {
	const bien = r.comprobaciones.every((c) => c.ok);
	const lista = r.comprobaciones.map((c) => `<li class="${c.ok ? "ok" : "mal"}">${c.ok ? "✔" : "✖"} ${escapar(c.descripcion)}${!c.ok && c.detalle ? `<br><small>${escapar(c.detalle)}</small>` : ""}</li>`).join("");
	const fotos = carpeta ? capturasDe(carpeta).map((f) => `<figure><figcaption>${escapar(f.replace(/\.html$/, ""))}</figcaption><pre>${fragmento(readFileSync(join(carpeta, f), "utf8"))}</pre></figure>`).join("") : "";
	return `<section><${nivel}>${bien ? "✔" : "✖"} ${escapar(titulo)}</${nivel}><p>${escapar(r.descripcion ?? "")}</p><ul>${lista}</ul>${fotos}</section>`;
}

function pagina(titulo, cuerpo) {
	const paleta = ["#15161e", "#f7768e", "#9ece6a", "#e0af68", "#7aa2f7", "#bb9af7", "#7dcfff", "#a9b1d6", "#414868", "#f7768e", "#9ece6a", "#e0af68", "#7aa2f7", "#bb9af7", "#7dcfff", "#c0caf5"];
	const variables = paleta.map((c, i) => `--p${i}:${c}`).join(";");
	return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapar(titulo)}</title><style>
:root{${variables};color-scheme:dark}body{margin:0;padding:16px;background:#1a1b26;color:#c0caf5;font:14px/1.4 system-ui,sans-serif}
h1{font-size:20px}h2{font-size:18px;margin:32px 0 4px;color:#7aa2f7}h3{font-size:16px;margin:20px 0 4px}h2 small,h3 small{color:#565f89;font-weight:normal;font-size:13px}
ul{padding-left:18px}li.ok{color:#9ece6a}li.mal{color:#f7768e}small{color:#a9b1d6}a{color:#7dcfff}
table{border-collapse:collapse}td{padding:3px 12px 3px 0;vertical-align:top}td.ok{color:#9ece6a}td.mal{color:#f7768e}td.fecha{color:#565f89}
figure{margin:12px 0}figcaption{color:#7aa2f7;font-size:12px;margin-bottom:4px}
pre{margin:0;padding:8px;background:#16161e;border:1px solid #292e42;border-radius:6px;overflow-x:auto;font:12px/1.15 "JetBrains Mono",Consolas,monospace;white-space:pre}
</style></head><body>${cuerpo}</body></html>`;
}

function paginaDeEscenario(r, fecha) {
	const cuerpo = `<p><a href="../index.html">‹ Volver al informe</a></p><h1>${escapar(r.nombre)} <small>${fechaLegible(fecha)} · ${r.segundos} s</small></h1>${bloque(r, { carpeta: r.capturas, titulo: "Última corrida", nivel: "h2" })}`;
	mkdirSync(r.capturas, { recursive: true });
	for (const f of capturasDe(r.capturas)) {
		const texto = readFileSync(join(r.capturas, f), "utf8");
		if (!ENVOLTURA.test(texto)) writeFileSync(join(r.capturas, f), pagina(`${r.nombre} · ${f.replace(/\.html$/, "")}`, `<h1>${escapar(r.nombre)} <small>${escapar(f.replace(/\.html$/, ""))}</small></h1><pre class="captura">${texto}</pre>`));
	}
	writeFileSync(join(r.capturas, "index.html"), pagina(r.nombre, cuerpo));
}

function indice(estado, nombres) {
	const conocidos = nombres.map((n) => ({ nombre: n, r: estado.escenarios[n] }));
	const total = conocidos.flatMap((x) => x.r?.comprobaciones ?? []);
	const fallas = total.filter((c) => !c.ok).length;
	const partes = [`<h1>Pruebas de pantalla: ${total.length - fallas} de ${total.length} comprobaciones bien</h1>`];

	partes.push(`<h2>Para revisar</h2>`);
	if (!estado.cambios.length) partes.push(`<p>Ningún cambio marcado para revisar.</p>`);
	for (const c of estado.cambios) {
		partes.push(`<h2>${escapar(c.cambio)} <small>${fechaLegible(c.fecha)}</small></h2>`);
		for (const r of c.escenarios) partes.push(bloque(r, { carpeta: join(REVISAR, c.id, r.nombre) }));
	}

	const enRevision = new Set((estado.cambios[0]?.escenarios ?? []).map((r) => r.nombre));
	const fallan = conocidos.filter((x) => x.r && !x.r.comprobaciones.every((c) => c.ok) && !enRevision.has(x.nombre));
	if (fallan.length) {
		partes.push(`<h2>Fallan ahora</h2>`);
		for (const x of fallan) partes.push(bloque({ ...x.r, nombre: x.nombre }, { carpeta: join(INFORME, x.nombre) }));
	}

	const filas = conocidos.map(({ nombre, r }) => {
		if (!r) return `<tr><td>·</td><td>${escapar(nombre)}</td><td class="fecha">sin correr</td><td></td></tr>`;
		const bien = r.comprobaciones.every((c) => c.ok);
		return `<tr><td class="${bien ? "ok" : "mal"}">${bien ? "✔" : "✖"}</td><td>${escapar(nombre)}</td><td class="fecha">${fechaLegible(r.fecha)}</td><td><a href="${encodeURI(nombre)}/index.html">capturas</a></td></tr>`;
	});
	partes.push(`<h2>Todos los escenarios</h2><table>${filas.join("")}</table>`);
	return pagina("Pruebas de pantalla", partes.join(""));
}

const carpeta = join(AQUI, "escenarios");
const todos = readdirSync(carpeta).filter((n) => n.endsWith(".mjs")).map((n) => basename(n, ".mjs")).sort();
const escenarios = todos.filter((n) => !filtros.length || filtros.some((f) => n.includes(f)));
mkdirSync(INFORME, { recursive: true });
const resultados = [];
for (const n of escenarios) resultados.push(await correrEscenario(join(carpeta, `${n}.mjs`)));

const estado = leerEstado();
const ahora = Date.now();
for (const r of resultados) {
	estado.escenarios[r.nombre] = { descripcion: r.descripcion, comprobaciones: r.comprobaciones, segundos: r.segundos, fecha: ahora };
	paginaDeEscenario(r, ahora);
}
for (const n of Object.keys(estado.escenarios)) if (!todos.includes(n)) delete estado.escenarios[n];
if (cambio) {
	const id = idDeCambio(ahora, cambio);
	for (const r of resultados) {
		const destino = join(REVISAR, id, r.nombre);
		mkdirSync(destino, { recursive: true });
		for (const f of capturasDe(r.capturas)) cpSync(join(r.capturas, f), join(destino, f));
	}
	estado.cambios = [{ id, cambio, fecha: ahora, escenarios: resultados.map((r) => ({ nombre: r.nombre, descripcion: r.descripcion, comprobaciones: r.comprobaciones })) }, ...estado.cambios.filter((c) => c.id !== id && c.cambio !== cambio)].slice(0, TOPE_CAMBIOS);
}
const vigentes = new Set(estado.cambios.map((c) => c.id));
if (existsSync(REVISAR)) for (const n of readdirSync(REVISAR)) if (!vigentes.has(n)) borrar(join(REVISAR, n), { carpeta: true });
writeFileSync(ARCHIVO_RESULTADOS, JSON.stringify(estado, null, 2));
writeFileSync(join(INFORME, "index.html"), indice(estado, todos));

const fallas = resultados.flatMap((r) => r.comprobaciones).filter((c) => !c.ok).length;
console.log(`\n${fallas ? "✖" : "✔"} ${resultados.length} escenarios, ${fallas} comprobaciones con falla. Informe: ${join(INFORME, "index.html")}`);
process.exit(fallas ? 1 : 0);
