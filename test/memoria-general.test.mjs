import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { carpetaDeMemoriaGeneral, llevarMemoriaGeneral } from "../config/lanzador/memoria-general.mjs";
import { elegirArranque } from "../config/lanzador/nzc.mjs";

const MOTOR = join(import.meta.dirname, "..", "memoriam", "dist", "memoriam.exe");
const CON_MOTOR = { skip: !existsSync(MOTOR) && "Memoriam no está compilada" };
const casaDePrueba = () => mkdtempSync(join(tmpdir(), "memoria general José Peña "));
const huella = (archivo) => createHash("sha256").update(readFileSync(archivo)).digest("hex");
const motor = (carpeta, ...args) => {
	const env = { ...process.env, ENGRAM_DATA_DIR: carpeta };
	for (const k of ["ENGRAM_URL", "ENGRAM_PORT", "ENGRAM_TOKEN"]) delete env[k];
	return execFileSync(MOTOR, args, { env, encoding: "utf8", windowsHide: true });
};
const libre = () => false;

test("la carpeta de la memoria general está con los datos de nzc-shell", () => {
	assert.equal(carpetaDeMemoriaGeneral("C:\\Users\\José Peña"), join("C:\\Users\\José Peña", ".organizacion-agentica", "memoria"));
});

test("sin memoria de antes no copia nada; con la de .engram lleva una copia, sin la nube de Engram, y la de antes queda igual", CON_MOTOR, () => {
	const casa = casaDePrueba();
	try {
		assert.equal(llevarMemoriaGeneral({ casa, enUso: libre }).estado, "nueva");
		assert.equal(existsSync(carpetaDeMemoriaGeneral(casa)), false);

		const vieja = join(casa, ".engram");
		motor(vieja, "save", "Precio del arroz", "El arroz cuesta 4.50 el kilo", "--project", "tienda");
		writeFileSync(join(vieja, "cloud.json"), JSON.stringify({ server_url: "https://nube.ejemplo.invalid", token: "t" }));
		writeFileSync(join(vieja, "memoriam-vigencia.json"), '{ "tienda": "2026-12-16" }\n');
		writeFileSync(join(vieja, "versiones-corregidas.json"), "[]\n");
		const antes = Object.fromEntries(readdirSync(vieja).filter((n) => !/lock$/.test(n) && existsSync(join(vieja, n)) && !n.startsWith("tmp")).map((n) => [n, huella(join(vieja, n))]));

		const r = llevarMemoriaGeneral({ casa, enUso: libre });
		assert.equal(r.estado, "llevada");
		const nueva = carpetaDeMemoriaGeneral(casa);
		assert.equal(existsSync(join(nueva, "cloud.json")), false, "la nube de Engram no viaja");
		assert.equal(existsSync(join(nueva, ".instance-id")), false, "la base nueva tiene su propia identidad");
		assert.match(motor(nueva, "search", "arroz", "--project", "tienda"), /Precio del arroz/, "la memoria llegó entera");
		assert.equal(readFileSync(join(nueva, "memoriam-vigencia.json"), "utf8"), '{ "tienda": "2026-12-16" }\n');
		assert.equal(existsSync(join(nueva, "versiones-corregidas.json")), true);
		assert.equal(existsSync(`${nueva}.llevando`), false, "no queda la carpeta de paso");
		for (const [nombre, h] of Object.entries(antes)) assert.equal(huella(join(vieja, nombre)), h, `la de antes queda igual: ${nombre}`);

		motor(nueva, "save", "Horario de la tienda", "Abre de 8 a 20", "--project", "tienda");
		assert.doesNotMatch(motor(vieja, "search", "horario", "--project", "tienda"), /Horario de la tienda/);
		assert.equal(llevarMemoriaGeneral({ casa, enUso: libre }).estado, "lista", "la segunda vez no copia de nuevo");
		assert.match(motor(nueva, "search", "horario", "--project", "tienda"), /Horario de la tienda/, "y no pisa lo nuevo");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("con el motor abierto sobre la memoria de antes, se lleva la próxima vez y esta sesión sigue con la de antes", () => {
	const casa = casaDePrueba();
	try {
		mkdirSync(join(casa, ".engram"));
		writeFileSync(join(casa, ".engram", "engram.db"), "base");
		assert.equal(llevarMemoriaGeneral({ casa, enUso: () => true }).estado, "despues");
		assert.equal(existsSync(carpetaDeMemoriaGeneral(casa)), false);
		const env = { NZC_PI_CLI: "C:\\pi\\cli.js", NZC_SHELL_CARPETA: join(casa, "sin-instalar") };
		assert.equal(elegirArranque(env, { casa, memoria: () => ({ estado: "despues" }) }).env.MEMORIAM_DATA_DIR, undefined);
		assert.equal(elegirArranque(env, { casa, memoria: () => ({ estado: "llevada" }) }).env.MEMORIAM_DATA_DIR, carpetaDeMemoriaGeneral(casa));
		assert.equal(elegirArranque(env, { casa, memoria: () => ({ estado: "nueva" }) }).env.MEMORIAM_DATA_DIR, carpetaDeMemoriaGeneral(casa));
		let llamada = false;
		const propia = elegirArranque({ ...env, MEMORIAM_DATA_DIR: "D:\\mi memoria" }, { casa, memoria: () => { llamada = true; return { estado: "lista" }; } });
		assert.equal(propia.env.MEMORIAM_DATA_DIR, "D:\\mi memoria");
		assert.equal(llamada, false);
	} finally {
		borrar(casa, { carpeta: true });
	}
});
