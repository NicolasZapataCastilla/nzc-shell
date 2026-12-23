import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { join } from "node:path";
import { bajarPrograma, repositorioDeMemoriam } from "../config/memoriam/bajar-programa.mjs";

const CONTENIDO = "programa de prueba\n";
const HUELLA = createHash("sha256").update(CONTENIDO).digest("hex");

async function preparar({ huella = HUELLA, contenido = CONTENIDO, estado = 200, ficha = true } = {}) {
	const raiz = mkdtempSync(join(tmpdir(), "nzc-bajar-"));
	const memoriam = join(raiz, "memoriam");
	mkdirSync(memoriam);
	execFileSync("git", ["init", "-q", memoriam]);
	execFileSync("git", ["-C", memoriam, "remote", "add", "origin", "https://github.com/dueno/memoriam.git"]);
	if (ficha) writeFileSync(join(memoriam, "huella-del-motor.json"), JSON.stringify({ version: "9.9.9", archivo: "memoriam.exe", sha256: huella }));
	const pedidos = [];
	const servidor = createServer((req, res) => {
		pedidos.push({ url: req.url, autorizacion: req.headers.authorization });
		if (req.url === "/dueno/memoriam/releases/download/v9.9.9/memoriam.exe") {
			res.writeHead(302, { location: "/archivo/memoriam.exe" });
			return res.end();
		}
		if (req.url === "/archivo/memoriam.exe" && estado === 200) {
			res.writeHead(200, { "content-type": "application/octet-stream" });
			return res.end(contenido);
		}
		res.writeHead(estado === 200 ? 404 : estado);
		res.end("Not Found");
	});
	await new Promise((listo) => servidor.listen(0, "127.0.0.1", listo));
	const base = `http://127.0.0.1:${servidor.address().port}`;
	const cerrar = async () => {
		await new Promise((listo) => servidor.close(listo));
		borrar(raiz, { carpeta: true });
	};
	return { raiz, memoriam, pedidos, base, cerrar };
}

test("baja el programa de la versión por HTTPS, sin gh ni sesión, comprueba la huella y lo deja en memoriam/dist", async () => {
	const c = await preparar();
	try {
		const r = await bajarPrograma({ raiz: c.raiz, base: c.base });
		assert.equal(r.ok, true, r.mensaje);
		assert.match(r.mensaje, /Memoriam 9\.9\.9, huella comprobada/);
		assert.equal(readFileSync(join(c.memoriam, "dist", "memoriam.exe"), "utf8"), CONTENIDO);
		assert.equal(c.pedidos[0].url, "/dueno/memoriam/releases/download/v9.9.9/memoriam.exe");
		assert.equal(c.pedidos.length, 2, "sigue la redirección hasta el archivo");
		assert.ok(c.pedidos.every((p) => p.autorizacion === undefined), "no manda ninguna sesión");
	} finally { await c.cerrar(); }
});

test("con destino, deja el programa en esa carpeta; si falla, el mensaje dice qué pasó sin hablar de compilar", async () => {
	const c = await preparar();
	const mala = await preparar({ contenido: "otro programa\n" });
	try {
		const destino = join(c.raiz, "otra", "carpeta");
		const r = await bajarPrograma({ raiz: c.raiz, base: c.base, destino });
		assert.equal(r.ok, true, r.mensaje);
		assert.equal(readFileSync(join(destino, "memoriam.exe"), "utf8"), CONTENIDO);
		assert.equal(existsSync(join(c.memoriam, "dist")), false);
		const f = await bajarPrograma({ raiz: mala.raiz, base: mala.base, destino: join(mala.raiz, "otra") });
		assert.equal(f.ok, false);
		assert.match(f.mensaje, /huella del programa bajado no coincide/);
		assert.doesNotMatch(f.mensaje, /compila/);
	} finally {
		await c.cerrar();
		await mala.cerrar();
	}
});

test("el programa se baja sin llamar a gh", () => {
	const codigo = readFileSync(join(import.meta.dirname, "..", "config", "memoriam", "bajar-programa.mjs"), "utf8");
	assert.doesNotMatch(codigo, /"release",\s*"download"|\["gh"\]/);
});

test("si la huella no coincide, no instala nada", async () => {
	const c = await preparar({ contenido: "otro programa\n" });
	try {
		const r = await bajarPrograma({ raiz: c.raiz, base: c.base });
		assert.equal(r.ok, false);
		assert.match(r.mensaje, /huella del programa bajado no coincide/);
		assert.equal(existsSync(join(c.memoriam, "dist", "memoriam.exe")), false);
	} finally { await c.cerrar(); }
});

test("si la versión no está publicada o no hay conexión, no instala nada y dice por qué", async () => {
	const c = await preparar({ estado: 404 });
	try {
		const r = await bajarPrograma({ raiz: c.raiz, base: c.base });
		assert.equal(r.ok, false);
		assert.match(r.mensaje, /No se pudo bajar el programa de Memoriam 9\.9\.9/);
		assert.doesNotMatch(r.mensaje, /compila/);
		assert.equal(existsSync(join(c.memoriam, "dist", "memoriam.exe")), false);
		const sinConexion = await bajarPrograma({ raiz: c.raiz, base: "http://127.0.0.1:1" });
		assert.equal(sinConexion.ok, false);
		assert.match(sinConexion.mensaje, /No se pudo bajar el programa de Memoriam/);
		assert.doesNotMatch(sinConexion.mensaje, /compila/);
	} finally { await c.cerrar(); }
});

test("sin ficha de huella, o con una que no se entiende, no pide nada y dice por qué", async () => {
	const sin = await preparar({ ficha: false });
	const mala = await preparar({ huella: "no-es-una-huella" });
	try {
		assert.match((await bajarPrograma({ raiz: sin.raiz, base: sin.base })).mensaje, /No está memoriam\/huella-del-motor\.json/);
		assert.match((await bajarPrograma({ raiz: mala.raiz, base: mala.base })).mensaje, /no se entiende/);
		assert.equal(mala.pedidos.length, 0, "no llega a pedir nada");
	} finally {
		await sin.cerrar();
		await mala.cerrar();
	}
});

test("el repositorio se lee del remoto del submódulo, con o sin .git", async () => {
	const c = await preparar();
	try {
		assert.equal(repositorioDeMemoriam(c.memoriam), "dueno/memoriam");
		execFileSync("git", ["-C", c.memoriam, "remote", "set-url", "origin", "git@github.com:otro/memoriam"]);
		assert.equal(repositorioDeMemoriam(c.memoriam), "otro/memoriam");
		execFileSync("git", ["-C", c.memoriam, "remote", "set-url", "origin", "https://gitlab.com/x/memoriam.git"]);
		assert.equal(repositorioDeMemoriam(c.memoriam), undefined);
	} finally { await c.cerrar(); }
});

test("la ficha de huella del repositorio coincide con la versión de Memoriam", () => {
	const raiz = join(import.meta.dirname, "..", "memoriam");
	const ficha = JSON.parse(readFileSync(join(raiz, "huella-del-motor.json"), "utf8"));
	const paquete = JSON.parse(readFileSync(join(raiz, "pi", "package.json"), "utf8"));
	assert.equal(ficha.version, paquete.version, "la huella es de la versión que se publica");
	assert.match(ficha.sha256, /^[0-9a-f]{64}$/);
	assert.equal(ficha.archivo, "memoriam.exe");
});
