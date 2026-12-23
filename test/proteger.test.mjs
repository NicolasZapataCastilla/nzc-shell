import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { revisarArchivo } from "../lib/proteger.ts";

const jwt = () => ["eyJ" + "hbGciOiJIUzI1NiJ9", "eyJ" + "zdWIiOiIxMjM0NTYifQ", "c2lnbmF0dXJh" + "ZmFsc2ExMjM"].join(".");
const portador = () => "Bearer " + "Zx9".repeat(10);
const patGithub = () => "github_" + "pat_" + "A1b".repeat(15);
const llave = () => ["-----BEGIN RSA " + "PRIVATE KEY-----", "MIIEow" + "IBAAKCAQEA", "-----END RSA " + "PRIVATE KEY-----"].join("\n");

function conArchivo(nombre, contenido, prueba) {
	const raiz = mkdtempSync(join(tmpdir(), "proteger-"));
	try {
		writeFileSync(join(raiz, nombre), contenido);
		return prueba(raiz);
	} finally {
		borrar(raiz, { carpeta: true });
	}
}

test("las claves que reconoce el detector común quedan fuera de Git, con la línea donde están", () => {
	const casos = [
		["sesion.json", `{\n  "token": "${jwt()}"\n}\n`, 2],
		["llamada.http", `GET /datos\nAuthorization: ${portador()}\n`, 2],
		["notas.txt", `Repositorio nuevo.\nUsa ${patGithub()} para entrar.\n`, 2],
		["acceso.txt", `Datos del local\nla contraseña del correo es ${"Azul#" + "2026"}\n`, 2],
		["servidor.txt", `Servidor\n\n${llave()}\n`, 3],
	];
	for (const [nombre, contenido, linea] of casos) {
		conArchivo(nombre, contenido, (raiz) => {
			const h = revisarArchivo(raiz, nombre);
			assert.equal(h?.riesgo, "clave", `${nombre} debería quedar fuera`);
			assert.equal(h.motivo, `clave en la línea ${linea}`, nombre);
		});
	}
});

test("lo que el detector común deja pasar (ejemplos y nombres de variables) entra a Git", () => {
	const casos = [
		["ejemplo.md", ["ENGRAM_CLOUD_TOKEN=your-token", "POSTGRES_PASSWORD=replace-with-strong-postgres-password", ""].join("\n")],
		["config.ts", 'export const opciones = { apiKey: "sin-clave", token: process.env.TOKEN };\n'],
		["LEEME.txt", "La contraseña es segura y la clave: verificación.\n"],
	];
	for (const [nombre, contenido] of casos) conArchivo(nombre, contenido, (raiz) => assert.equal(revisarArchivo(raiz, nombre), undefined, nombre));
});

test("el nombre del archivo, los pesados y los datos se siguen revisando igual", () => {
	conArchivo("servidor.pem", "texto\n", (raiz) => assert.deepEqual(revisarArchivo(raiz, "servidor.pem")?.motivo, "nombre de credenciales"));
	conArchivo("ventas.csv", "fecha,monto\n", (raiz) => assert.equal(revisarArchivo(raiz, "ventas.csv")?.riesgo, "datos"));
	conArchivo("app.ts", "export const total = 1;\n", (raiz) => assert.equal(revisarArchivo(raiz, "app.ts"), undefined));
});
