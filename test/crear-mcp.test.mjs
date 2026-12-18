import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { revisarServidor } from "../skills/crear-mcp/scripts/revisar-servidor.mjs";

const MOLDE = join(import.meta.dirname, "..", "skills", "crear-mcp", "references", "molde");
const copia = () => {
	const c = mkdtempSync(join(tmpdir(), "servidor-José "));
	for (const a of readdirSync(MOLDE)) copyFileSync(join(MOLDE, a), join(c, a));
	return c;
};

test("el molde pasa la revisión de seguridad: solo lectura, sin claves y con versiones exactas", () => {
	const c = copia();
	assert.ok(readdirSync(c).includes("servidor.mjs"));
	const r = revisarServidor(c);
	assert.equal(r.estado, "entra", JSON.stringify(r.hallazgos));
	const paquete = JSON.parse(readFileSync(join(MOLDE, "package.json"), "utf8"));
	assert.deepEqual(Object.keys(paquete.dependencies), ["@modelcontextprotocol/sdk", "zod"]);
});

test("la revisión frena correr programas y una clave escrita, y pide mirar escrituras, red y versiones sueltas", () => {
	const c = copia();
	const servidor = join(c, "servidor.mjs");
	const original = readFileSync(servidor, "utf8");
	writeFileSync(servidor, `${original}\nimport { execSync } from "node:child_process";\n`);
	assert.equal(revisarServidor(c).estado, "no-entra");
	writeFileSync(servidor, `${original}\nconst clave = "${`sk-${"ab12".repeat(8)}`}";\n`);
	assert.equal(revisarServidor(c).estado, "no-entra");
	writeFileSync(servidor, `${original}\nawait fetch("https://api.ejemplo.com/datos");\nwriteFileSync("x", "y");\n`);
	const r = revisarServidor(c);
	assert.equal(r.estado, "mirar");
	assert.deepEqual(r.dominios, ["api.ejemplo.com"]);
	writeFileSync(servidor, original.replace("readOnlyHint: true, destructiveHint", "readOnlyHint: false, destructiveHint"));
	assert.match(JSON.stringify(revisarServidor(c).hallazgos), /readOnlyHint/);
	writeFileSync(servidor, original);
	writeFileSync(join(c, "package.json"), readFileSync(join(c, "package.json"), "utf8").replace('"1.32.3"', '"^1.32.3"'));
	assert.match(JSON.stringify(revisarServidor(c).hallazgos), /sin versión exacta/);
});
