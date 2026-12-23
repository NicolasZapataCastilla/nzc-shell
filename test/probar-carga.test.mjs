import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { borrar } from "../lib/borrar.ts";

const SCRIPT = fileURLToPath(new URL("../skills/crear-hook/scripts/probar-carga.mjs", import.meta.url));
const probar = (archivo) => spawnSync(process.execPath, [SCRIPT, archivo], { encoding: "utf8", timeout: 60000 });

test("un hook que carga pasa; uno con un error de escritura o con un archivo que falta, no, y dice por qué", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-probar-carga-"));
	try {
		const bueno = join(c, "bueno.ts");
		writeFileSync(bueno, `import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";\nexport default function (pi: ExtensionAPI): void {\n\tpi.on("tool_call", (e) => (e.toolName === "bash" ? undefined : undefined));\n}\n`);
		const r1 = probar(bueno);
		assert.equal(r1.status, 0, r1.stdout + r1.stderr);
		assert.match(r1.stdout, /carga bien/);

		const roto = join(c, "roto.ts");
		writeFileSync(roto, "export default function (pi) {\n  pi.on('tool_call', (e) => {\n    if (e.toolName === 'bash' {\n  });\n}\n");
		const r2 = probar(roto);
		assert.equal(r2.status, 1);
		assert.match(r2.stdout + r2.stderr, /no carga/);
		assert.match(r2.stdout + r2.stderr, /línea 3/);

		const falta = join(c, "falta.ts");
		writeFileSync(falta, `import { algo } from "./no-existe.ts";\nexport default function (pi) { pi.on("input", () => algo()); }\n`);
		const r3 = probar(falta);
		assert.equal(r3.status, 1);
		assert.match(r3.stdout + r3.stderr, /no-existe/);

		const sinFuncion = join(c, "sin-funcion.ts");
		writeFileSync(sinFuncion, "export const x = 1;\n");
		assert.equal(probar(sinFuncion).status, 1, "sin la función que Pi llama, tampoco");

		assert.equal(probar(join(c, "no-esta.ts")).status, 1, "un archivo que no existe");
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("crear-hook prueba la carga antes de guardar el hook", () => {
	const skill = readFileSync(fileURLToPath(new URL("../skills/crear-hook/SKILL.md", import.meta.url)), "utf8");
	const paso = skill.slice(skill.indexOf("4. **Test it before saving"), skill.indexOf("5. **Save"));
	assert.match(paso, /`node scripts\/probar-carga\.mjs <file>`/);
	assert.match(paso, /carga bien/);
	assert.match(paso, /does not get saved until the tests and this check pass/);
});
