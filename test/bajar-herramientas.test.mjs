import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bajarHerramientas, HERRAMIENTAS } from "../config/pi/bajar-herramientas.mjs";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const TAR = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");

async function preparar(t, { estado = 200, otraHuella = false, conTilde = false } = {}) {
	const temporal = mkdtempSync(join(tmpdir(), "nzc-herramientas-"));
	t.after(() => borrarCarpeta(temporal, { reintentos: 5 }));
	const c = conTilde ? join(temporal, "José Peña") : temporal;
	mkdirSync(c, { recursive: true });
	mkdirSync(join(c, "zip", "prueba-1.0-x86_64"), { recursive: true });
	writeFileSync(join(c, "zip", "prueba-1.0-x86_64", "prueba.exe"), "programa de prueba\n");
	execFileSync(TAR, ["-a", "-cf", join(c, "prueba.zip"), "-C", join(c, "zip"), "prueba-1.0-x86_64"]);
	const zip = readFileSync(join(c, "prueba.zip"));
	const huella = createHash("sha256").update(otraHuella ? "otra cosa" : zip).digest("hex");
	const pedidos = [];
	const servidor = createServer((req, res) => {
		pedidos.push(req.url);
		if (req.url === "/duena/prueba/releases/download/1.0/prueba.zip") {
			res.writeHead(302, { location: "/archivo/prueba.zip" });
			return res.end();
		}
		if (req.url === "/archivo/prueba.zip" && estado === 200) {
			res.writeHead(200, { "content-type": "application/zip" });
			return res.end(zip);
		}
		res.writeHead(estado === 200 ? 404 : estado);
		res.end("Not Found");
	});
	await new Promise((listo) => servidor.listen(0, "127.0.0.1", listo));
	t.after(() => new Promise((listo) => servidor.close(listo)));
	const herramientas = [{ nombre: "prueba", version: "1.0", programa: "prueba.exe", ruta: "/duena/prueba/releases/download/1.0/prueba.zip", sha256: huella }];
	return { pi: join(c, "pi"), base: `http://127.0.0.1:${servidor.address().port}`, herramientas, pedidos };
}

test("baja el zip de la versión, comprueba su huella y deja solo el programa en bin/", { skip: process.platform !== "win32" }, async (t) => {
	const c = await preparar(t);
	const r = await bajarHerramientas(c.pi, { base: c.base, herramientas: c.herramientas });
	assert.equal(r.ok, true, r.mensaje);
	assert.match(r.mensaje, /prueba 1\.0, huella comprobada/);
	assert.equal(readFileSync(join(c.pi, "bin", "prueba.exe"), "utf8"), "programa de prueba\n");
	assert.deepEqual(readdirSync(join(c.pi, "bin")), ["prueba.exe"], "sin el zip ni la carpeta temporal");
});

test("en una ruta con tilde (como C:\\Users\\José) tampoco queda la carpeta temporal", { skip: process.platform !== "win32" }, async (t) => {
	const c = await preparar(t, { conTilde: true });
	const r = await bajarHerramientas(c.pi, { base: c.base, herramientas: c.herramientas });
	assert.equal(r.ok, true, r.mensaje);
	assert.deepEqual(readdirSync(join(c.pi, "bin")), ["prueba.exe"]);
});

test("si ya está, no la vuelve a bajar", { skip: process.platform !== "win32" }, async (t) => {
	const c = await preparar(t);
	mkdirSync(join(c.pi, "bin"), { recursive: true });
	writeFileSync(join(c.pi, "bin", "prueba.exe"), "la que ya estaba");
	const r = await bajarHerramientas(c.pi, { base: c.base, herramientas: c.herramientas });
	assert.equal(r.ok, true);
	assert.match(r.mensaje, /ya está/);
	assert.equal(c.pedidos.length, 0);
	assert.equal(readFileSync(join(c.pi, "bin", "prueba.exe"), "utf8"), "la que ya estaba");
});

test("si la huella no coincide o no se puede bajar, no deja nada", { skip: process.platform !== "win32" }, async (t) => {
	for (const caso of [{ otraHuella: true }, { estado: 503 }]) {
		const c = await preparar(t, caso);
		const r = await bajarHerramientas(c.pi, { base: c.base, herramientas: c.herramientas });
		assert.equal(r.ok, false);
		assert.match(r.mensaje, caso.otraHuella ? /la huella no coincide/ : /no se pudo bajar/);
		assert.deepEqual(readdirSync(join(c.pi, "bin")), [], "bin/ queda vacía");
	}
});

test("fija fd y ripgrep en sus versiones probadas, de sus repositorios oficiales, y el instalador las deja", () => {
	assert.deepEqual(HERRAMIENTAS.map((h) => `${h.programa} ${h.version}`), ["fd.exe 10.5.2", "rg.exe 15.2.0"]);
	for (const h of HERRAMIENTAS) {
		assert.match(h.ruta, /^\/(sharkdp\/fd|BurntSushi\/ripgrep)\/releases\/download\/v?[\d.]+\/[\w.-]+-x86_64-pc-windows-msvc\.zip$/);
		assert.ok(h.ruta.includes(h.version));
		assert.match(h.sha256, /^[0-9a-f]{64}$/);
	}
	const programas = readFileSync(join(RAIZ, "config", "instalacion", "programas.mjs"), "utf8");
	assert.ok(programas.includes("await bajarHerramientas("), "la instalación las deja en la carpeta de la versión");
	assert.ok(!existsSync(join(RAIZ, "config", "pi", "bin")), "no deja nada dentro del repositorio");
});
