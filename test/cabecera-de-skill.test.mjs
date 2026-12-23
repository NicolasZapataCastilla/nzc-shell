import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { borrarCarpeta } from "./borrar-carpeta.mjs";
import { conversarConPi, rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";

const EXTENSION = fileURLToPath(new URL("../extensions/skills-y-hooks.ts", import.meta.url));

test("si la cabecera de una skill recién escrita no se puede leer, la IA se entera y la corrige", { skip: !rutaDePi() && "Pi no está instalado" }, async () => {
	const dir = mkdtempSync(join(tmpdir(), "nzc-cabecera-"));
	const path = join(dir, "resumen", "SKILL.md");
	const escribir = (descripcion) => ({ herramienta: { nombre: "write", argumentos: { path, content: `---\nname: resumen\ndescription: ${descripcion}\n---\n\n# Resumen\n` } } });
	const t = await abrirTuberiaFalsa({ guion: [escribir("Writes three lines: Hecho, Pendiente. Use when asked."), escribir('"Writes three lines: Hecho, Pendiente. Use when asked."'), { texto: "Listo." }] });
	try {
		const r = await conversarConPi({ base: t.base, modelo: "falsa-beta", mensaje: "crea la skill", extra: ["-e", EXTENSION, "--tools", "write"] });
		assert.equal(r.codigo, 0, r.errores);
		const visto = t.pedidos.map((p) => JSON.stringify(p.mensajes));
		assert.equal(visto[1].split("This skill will NOT load").length - 1, 1, "avisa en la mal escrita");
		assert.equal(visto[2].split("This skill will NOT load").length - 1, 1, "y ya no en la corregida");
	} finally {
		await t.cerrar();
		borrarCarpeta(dir, { reintentos: 5 });
	}
});

test("el molde trae la descripción entre comillas", () => {
	assert.match(readFileSync(new URL("../skills/crear-skill/references/molde.md", import.meta.url), "utf8"), /^description: ".+"$/m);
});
