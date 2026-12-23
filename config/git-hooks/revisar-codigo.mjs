import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buscarComentarios, buscarHistoria, buscarInternos, patronDeAutores, patronInterno, revisaInterno, tieneComentarios } from "./revisar-historia.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const HERRAMIENTAS = process.env.NZC_REVISION_HERRAMIENTAS ?? resolve(AQUI, "../revision/node_modules");
const CODIGO_JS = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/i;
const CODIGO_GO = /\.go$/i;
const ARCHIVO_DE_CONTEXTO = /(^|\/)(AGENTS(\.override)?|CLAUDE(\.local)?)\.md$/i;
const TOPE_CONTEXTO_POR_DEFECTO = 5000;
const TOPE_LINEAS = 25;

const correr = (programa, args, opciones = {}) =>
	spawnSync(programa, args, { encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024, ...opciones });

export function archivosDelGuardado(raiz) {
	const r = correr("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"], { cwd: raiz });
	return (r.stdout ?? "").split("\0").filter(Boolean);
}

export function revisionesQueTocan(raiz, archivos, producto = false) {
	const js = archivos.some((a) => CODIGO_JS.test(a));
	const go = archivos.filter((a) => CODIGO_GO.test(a));
	return {
		contexto: archivos.filter((a) => ARCHIVO_DE_CONTEXTO.test(a)),
		historia: archivos.filter((a) => tieneComentarios(a, producto)),
		interno: producto ? archivos.filter(revisaInterno) : [],
		tipos: js && existsSync(join(raiz, "tsconfig.json")),
		lint: js && existsSync(join(raiz, "biome.json")),
		go,
	};
}

export function topeDeContexto(archivo = resolve(AQUI, "../presupuesto.json")) {
	try {
		const tope = JSON.parse(readFileSync(archivo, "utf8")).topeArchivoDeContexto;
		return typeof tope === "number" && tope > 0 ? tope : TOPE_CONTEXTO_POR_DEFECTO;
	} catch {
		return TOPE_CONTEXTO_POR_DEFECTO;
	}
}

function revisarContexto(raiz, archivos) {
	const tope = topeDeContexto();
	const pasados = [];
	for (const a of archivos) {
		const texto = correr("git", ["show", `:${a}`], { cwd: raiz }).stdout ?? "";
		if (texto.length > tope) pasados.push(`${a}: ${texto.length.toLocaleString("es-PE").replace(/,/g, ".")} caracteres; sobran ${(texto.length - tope).toLocaleString("es-PE").replace(/,/g, ".")}`);
	}
	if (!pasados.length) return { ok: true };
	return { ok: false, salida: `${pasados.join("\n")}\nTope por archivo de contexto: ${tope.toLocaleString("es-PE").replace(/,/g, ".")} caracteres. Se carga en cada sesión: deja las reglas y un índice de rutas, y el detalle en documentos o skills.` };
}

function recortar(texto, raiz) {
	const limpio = texto.replaceAll(raiz.replaceAll("\\", "/") + "/", "").replaceAll(raiz + "\\", "");
	const lineas = limpio.split(/\r?\n/).filter((l) => l.trim());
	const vistas = lineas.slice(0, TOPE_LINEAS).map((l) => `  ${l}`);
	if (lineas.length > TOPE_LINEAS) vistas.push(`  … y ${lineas.length - TOPE_LINEAS} líneas más`);
	return vistas.join("\n");
}

function carpetaDePi() {
	const propio = process.env.NZC_PI_PAQUETE;
	if (propio && existsSync(join(propio, "package.json"))) return propio;
	const candidatas = [];
	if (process.env.APPDATA) candidatas.push(join(process.env.APPDATA, "npm", "node_modules"));
	const npm = correr(process.platform === "win32" ? "npm.cmd" : "npm", ["root", "-g"], { shell: process.platform === "win32" });
	if (npm.status === 0 && npm.stdout.trim()) candidatas.push(npm.stdout.trim());
	for (const c of candidatas) {
		const pi = join(c, "@earendil-works", "pi-coding-agent");
		if (existsSync(join(pi, "package.json"))) return pi;
	}
	return undefined;
}

function tsconfigConPi(raiz) {
	const base = join(raiz, "tsconfig.json").replaceAll("\\", "/");
	const pi = carpetaDePi();
	const opciones = {};
	if (pi) {
		const dep = join(pi, "node_modules").replaceAll("\\", "/");
		const p = pi.replaceAll("\\", "/");
		opciones.paths = {
			"@earendil-works/pi-coding-agent": [p],
			"@earendil-works/pi-tui": [`${dep}/@earendil-works/pi-tui`],
			"@earendil-works/pi-ai": [`${dep}/@earendil-works/pi-ai`],
			"@earendil-works/pi-ai/*": [`${dep}/@earendil-works/pi-ai/dist/*`],
			typebox: [`${dep}/typebox`],
		};
		opciones.typeRoots = [`${dep}/@types`];
	}
	const carpeta = join(tmpdir(), "nzc-revision");
	mkdirSync(carpeta, { recursive: true });
	const archivo = join(carpeta, `${createHash("sha1").update(raiz).digest("hex").slice(0, 12)}.json`);
	writeFileSync(archivo, JSON.stringify({ extends: base, compilerOptions: opciones }, null, 2));
	return archivo;
}

function revisarHistoria(raiz, archivos) {
	const dif = correr("git", ["diff", "--cached", "-U1", "--no-color", "--no-ext-diff", "--", ...archivos], { cwd: raiz });
	const log = correr("git", ["log", "-500", "--format=%an%n%cn"], { cwd: raiz });
	const autores = patronDeAutores(log.status === 0 ? log.stdout.split("\n") : []);
	const hallazgos = buscarHistoria(dif.stdout ?? "", autores);
	if (!hallazgos.length) return { ok: true };
	return { ok: false, salida: hallazgos.map((h) => `${h.archivo}:${h.linea}  [${h.familia}]  ${h.comentario}`).join("\n") };
}

const listaInterna = (raiz) => correr("git", ["config", "--local", "--get", "nzc.terminosInternos"], { cwd: raiz }).stdout?.trim() ?? "";

function revisarComentarios(raiz, archivos) {
	const dif = correr("git", ["diff", "--cached", "-U0", "--no-color", "--no-ext-diff", "--", ...archivos], { cwd: raiz });
	const hallazgos = buscarComentarios(dif.stdout ?? "");
	if (!hallazgos.length) return { ok: true };
	return { ok: false, salida: hallazgos.map((h) => `${h.archivo}:${h.linea}  ${h.comentario}`).join("\n") };
}

function revisarInterno(raiz, archivos) {
	const ruta = listaInterna(raiz);
	if (!existsSync(ruta)) return { ok: false, salida: `No está la lista interna que dice nzc.terminosInternos: ${ruta}`, yaRecortado: true };
	const patron = patronInterno(readFileSync(ruta, "utf8"));
	const dif = correr("git", ["diff", "--cached", "-U1", "--no-color", "--no-ext-diff", "--", ...archivos], { cwd: raiz });
	const hallazgos = buscarInternos(dif.stdout ?? "", patron);
	if (!hallazgos.length) return { ok: true };
	return { ok: false, salida: hallazgos.map((h) => `${h.archivo}:${h.linea}  [${h.termino}]  ${h.texto}`).join("\n") };
}

function revisarTipos(raiz) {
	const tsc = join(HERRAMIENTAS, "typescript", "bin", "tsc");
	if (!existsSync(tsc)) return { falta: "TypeScript" };
	const temporal = tsconfigConPi(raiz);
	let r;
	try {
		r = correr(process.execPath, [tsc, "-p", temporal, "--pretty", "false"], { cwd: raiz });
	} finally {
		try { unlinkSync(temporal); } catch {  }
	}
	return r.status === 0 ? { ok: true } : { ok: false, salida: (r.stdout ?? "") + (r.stderr ?? "") };
}

function revisarLint(raiz) {
	const biome = join(HERRAMIENTAS, "@biomejs", "biome", "bin", "biome");
	if (!existsSync(biome)) return { falta: "Biome" };
	const r = correr(process.execPath, [biome, "lint", "--colors=off", "--max-diagnostics=20", "--diagnostic-level=warn", "--error-on-warnings"], { cwd: raiz });
	return r.status === 0 ? { ok: true } : { ok: false, salida: (r.stdout ?? "") + (r.stderr ?? "") };
}

function herramientasGo(raiz) {
	const portatil = join(raiz, "herramientas");
	const goPortatil = join(portatil, "go", "bin", process.platform === "win32" ? "go.exe" : "go");
	const env = { ...process.env, GOTOOLCHAIN: "local", CGO_ENABLED: "0" };
	let go = "go";
	if (existsSync(goPortatil)) {
		go = goPortatil;
		Object.assign(env, { GOROOT: join(portatil, "go"), GOPATH: join(portatil, "gopath"), GOCACHE: join(portatil, "gocache"), GOMODCACHE: join(portatil, "gopath", "pkg", "mod") });
		const nombrePath = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
		env[nombrePath] = join(portatil, "go", "bin") + delimiter + (env[nombrePath] ?? "");
	} else if (correr("go", ["version"]).status !== 0) return undefined;
	const gofmt = go === "go" ? "gofmt" : join(portatil, "go", "bin", process.platform === "win32" ? "gofmt.exe" : "gofmt");
	let golangci;
	const carpetaLint = join(portatil, "golangci");
	if (existsSync(carpetaLint)) {
		for (const sub of readdirSync(carpetaLint)) {
			const exe = join(carpetaLint, sub, process.platform === "win32" ? "golangci-lint.exe" : "golangci-lint");
			if (existsSync(exe)) golangci = exe;
		}
	}
	if (!golangci && correr("golangci-lint", ["version"]).status === 0) golangci = "golangci-lint";
	return { go, gofmt, golangci, env };
}

function moduloDe(raiz, archivo) {
	let dir = dirname(join(raiz, archivo));
	while (dir.startsWith(raiz)) {
		if (existsSync(join(dir, "go.mod"))) return dir;
		const arriba = dirname(dir);
		if (arriba === dir) break;
		dir = arriba;
	}
	return undefined;
}

function revisarGo(raiz, archivos) {
	const h = herramientasGo(raiz);
	if (!h) return { falta: "Go" };
	const fallas = [];
	const sinFormato = archivos.filter((a) => {
		const contenido = correr("git", ["show", `:${a}`], { cwd: raiz, encoding: "buffer" }).stdout;
		const r = spawnSync(h.gofmt, ["-l"], { input: contenido, encoding: "utf8", env: h.env, windowsHide: true });
		return r.status === 0 && r.stdout.trim() !== "";
	});
	if (sinFormato.length) fallas.push(`Formato de Go (corre gofmt -w):\n${sinFormato.map((a) => `  ${a}`).join("\n")}`);
	const porModulo = new Map();
	for (const a of archivos) {
		const m = moduloDe(raiz, a);
		if (!m) continue;
		const paquete = "./" + relative(m, dirname(join(raiz, a))).replaceAll("\\", "/");
		if (!porModulo.has(m)) porModulo.set(m, new Set());
		porModulo.get(m).add(paquete === "./" ? "." : paquete);
	}
	for (const [modulo, paquetes] of porModulo) {
		const lista = [...paquetes];
		const vet = correr(h.go, ["vet", ...lista], { cwd: modulo, env: h.env });
		if (vet.status !== 0) fallas.push(`go vet:\n${recortar((vet.stdout ?? "") + (vet.stderr ?? ""), modulo)}`);
		if (h.golangci && existsSync(join(modulo, ".golangci.yml"))) {
			const lint = correr(h.golangci, ["run", "--new-from-rev=HEAD", ...lista], { cwd: modulo, env: h.env });
			if (lint.status !== 0) fallas.push(`golangci-lint (solo lo nuevo):\n${recortar((lint.stdout ?? "") + (lint.stderr ?? ""), modulo)}`);
		}
	}
	return fallas.length ? { ok: false, salida: fallas.join("\n\n"), yaRecortado: true } : { ok: true };
}

function principal() {
	const raiz = correr("git", ["rev-parse", "--show-toplevel"]).stdout?.trim();
	if (!raiz) return 0;
	const raizNativa = resolve(raiz);
	const archivos = archivosDelGuardado(raizNativa);
	const producto = Boolean(listaInterna(raizNativa));
	const toca = revisionesQueTocan(raizNativa, archivos, producto);
	const comentarios = producto ? toca.historia.filter((a) => !/\.md$/i.test(a)) : [];
	if (!toca.contexto.length && !toca.historia.length && !toca.interno.length && !toca.tipos && !toca.lint && !toca.go.length) return 0;

	const inicio = Date.now();
	const resultados = [];
	if (toca.contexto.length) resultados.push(["contexto", revisarContexto(raizNativa, toca.contexto)]);
	if (toca.historia.length) resultados.push(["historia", revisarHistoria(raizNativa, toca.historia)]);
	if (comentarios.length) resultados.push(["comentarios", revisarComentarios(raizNativa, comentarios)]);
	if (toca.interno.length) resultados.push(["interno", revisarInterno(raizNativa, toca.interno)]);
	if (toca.tipos) resultados.push(["tipos", revisarTipos(raizNativa)]);
	if (toca.lint) resultados.push(["lint", revisarLint(raizNativa)]);
	if (toca.go.length) resultados.push(["Go", revisarGo(raizNativa, toca.go)]);

	const faltan = resultados.filter(([, r]) => r.falta).map(([, r]) => r.falta);
	if (faltan.length) {
		const delExtra = faltan.some((f) => f !== "Go");
		console.error(`⚠ Revisión del código: falta ${faltan.join(" y ")}, esa parte no se revisó.${delExtra ? " TypeScript y Biome son el extra de la revisión de código: se suma volviendo a correr instalar.ps1." : ""}`);
	}
	const fallas = resultados.filter(([, r]) => r.ok === false);
	const segundos = ((Date.now() - inicio) / 1000).toFixed(1).replace(".", ",");
	if (!fallas.length) {
		const hechas = resultados.filter(([, r]) => r.ok).map(([n]) => n);
		if (hechas.length) console.error(`✓ Revisión del código: ${hechas.join(", ")} sin errores (${segundos} s).`);
		return 0;
	}
	console.error(`\n✖ La revisión del código encontró errores (${fallas.map(([n]) => n).join(", ")}). No se guarda.\n`);
	for (const [nombre, r] of fallas) {
		console.error(`── ${nombre} ──`);
		console.error(r.yaRecortado ? r.salida : recortar(r.salida, raizNativa));
		console.error("");
	}
	console.error("Qué hacer: corrige lo que dice cada línea (archivo, línea y motivo) y vuelve a guardar.");
	if (fallas.some(([n]) => n === "lint")) console.error("Si una regla no aplica a un archivo, va en overrides de biome.json, con el archivo y la regla.");
	if (fallas.some(([n]) => n === "comentarios")) console.error("Comentarios: el código del producto no lleva comentarios; lo que hace falta explicar va a su documento de docs/.");
	if (fallas.some(([n]) => n === "historia")) {
		console.error("Historia: el comentario dice solo lo vigente (para qué sirve y por qué está así); la historia vive en Git.");
		console.error("Si la línea de verdad la necesita (un ejemplo de formato), anota: nzc-ignore historia: <motivo>.");
	}
	if (fallas.some(([n]) => n === "interno")) {
		console.error("Interno: esa línea nombra algo de la lista interna del equipo; va a la carpeta interna, no al repositorio.");
		console.error("Si la línea de verdad la necesita, anota: nzc-ignore interno: <motivo>.");
	}
	return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(principal());
