import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = join(import.meta.dirname, "..");
const leer = (...ruta) => readFileSync(join(RAIZ, ...ruta), "utf8");

test("los pasos del instalador van seguidos desde el 1, y la guía usa los mismos números", () => {
	const numeros = [...leer("instalar.ps1").matchAll(/^\s*Paso ["'](\d+)\. /gm)].map((m) => Number(m[1]));
	const distintos = [...new Set(numeros)];
	assert.deepEqual(distintos, distintos.map((_, i) => i + 1), `pasos del instalador: ${distintos.join(", ")}`);
	const guia = leer("docs", "instalacion.md");
	const inicio = guia.indexOf("Con tu sí, en orden");
	const fin = guia.indexOf("Se puede volver a correr sin romper nada", inicio);
	const enLaGuia = [...guia.slice(inicio, fin).matchAll(/^\* \*\*(\d+)\.\*\*/gm)].map((m) => Number(m[1]));
	assert.deepEqual(enLaGuia, distintos, "la guía nombra los mismos pasos que el instalador");
});

test("el dictado se instala dentro del paso 1, sin una numeración propia", () => {
	const handy = leer("config", "entorno", "handy", "instalar.ps1");
	const numerados = handy.split("\n").filter((l) => /Write-Host\s+["']\s*\d+\.\s/.test(l));
	assert.deepEqual(numerados, [], "el instalador del dictado no numera sus partes");
	assert.ok(/Write-Host\s+["']\s{2}Dictado: /.test(handy), "cada parte del dictado dice que es del dictado, con la sangría del paso 1");
});

test("los documentos nombran el paso del comando nzc con su número nuevo", () => {
	const numeros = [...leer("instalar.ps1").matchAll(/^\s*Paso ["'](\d+)\. El comando nzc/gm)].map((m) => m[1]);
	assert.equal(numeros.length, 1);
	for (const doc of ["portabilidad.md", "terminal.md"]) {
		const texto = leer("docs", doc);
		assert.ok(!/paso 10\b/.test(texto), `${doc} no nombra el paso 10`);
		assert.ok(texto.includes(`paso ${numeros[0]})`), `${doc} nombra el paso ${numeros[0]}`);
	}
});
