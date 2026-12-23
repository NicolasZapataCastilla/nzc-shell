import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CON_TIPO = /^(feat|fix|docs|refactor|test|chore|perf)(\(([^()\s]+)\))?(!)?: (.+)$/;
const ETIQUETAS = { feat: "nuevo", fix: "arreglo", perf: "más rápido o liviano" };
const OTROS = { docs: "de documentación", refactor: "de orden del código", test: "de pruebas", chore: "de mantenimiento" };

export function analizar(titulos) {
	const r = { obliga: [], cambios: [], otros: {}, sinTipo: [] };
	for (const t of titulos) {
		const m = CON_TIPO.exec(t.trim());
		if (!m) {
			if (t.trim()) r.sinTipo.push(t.trim());
			continue;
		}
		const [, tipo, , zona, rompe, descripcion] = m;
		if (rompe) r.obliga.push({ tipo, zona, descripcion });
		else if (ETIQUETAS[tipo]) r.cambios.push({ tipo, zona, descripcion });
		else r.otros[tipo] = (r.otros[tipo] ?? 0) + 1;
	}
	return r;
}

export function siguiente(version, analisis) {
	const [x, y, z] = version.replace(/^v/, "").split(".").map(Number);
	if (analisis.obliga.length) return x === 0 ? `0.${y + 1}.0` : `${x + 1}.0.0`;
	if (analisis.cambios.some((c) => c.tipo === "feat")) return `${x}.${y + 1}.0`;
	return `${x}.${y}.${z + 1}`;
}

export function seccion(version, analisis) {
	const linea = (etiqueta, c) => `* **${etiqueta}${c.zona ? ` (${c.zona})` : ""}:** ${c.descripcion}.`;
	const lineas = [`## ${version}`, ""];
	for (const c of analisis.obliga) lineas.push(linea("⚠ obliga", c));
	for (const c of analisis.cambios) lineas.push(linea(ETIQUETAS[c.tipo], c));
	const otros = Object.entries(analisis.otros).map(([t, n]) => `${n} ${OTROS[t]}`);
	if (otros.length) lineas.push(`* **además:** ${otros.join(", ")}.`);
	if (analisis.sinTipo.length) {
		if (lineas.length > 2) lineas.push("");
		lineas.push("Guardados sin tipo, por revisar a mano:", ...analisis.sinTipo.map((t) => `* ${t}`));
	}
	return `${lineas.join("\n")}\n`;
}

function versionDeLaFicha(carpeta) {
	for (const ficha of ["package.json", join("pi", "package.json")]) {
		const ruta = join(carpeta, ficha);
		if (existsSync(ruta)) return JSON.parse(readFileSync(ruta, "utf8")).version ?? "0.0.0";
	}
	return "0.0.0";
}

function principal() {
	const carpeta = resolve(process.argv[2] ?? ".");
	const git = (...a) => execFileSync("git", a, { cwd: carpeta, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
	let etiqueta = "";
	try {
		etiqueta = git("describe", "--tags", "--abbrev=0", "--match", "v*");
	} catch {
		etiqueta = "";
	}
	const rango = etiqueta ? [`${etiqueta}..HEAD`] : ["HEAD"];
	const titulos = git("log", "--no-merges", "--format=%s", ...rango).split("\n").filter(Boolean);
	if (!titulos.length) {
		console.log(`Sin guardados nuevos desde ${etiqueta || "el inicio"}.`);
		return 0;
	}
	const analisis = analizar(titulos);
	const base = etiqueta || versionDeLaFicha(carpeta);
	console.log(`Desde ${etiqueta || `el inicio, sobre la ${base} de su package.json`}: ${titulos.length} guardado(s).\n`);
	console.log(seccion(siguiente(base, analisis), analisis));
	return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(principal());
