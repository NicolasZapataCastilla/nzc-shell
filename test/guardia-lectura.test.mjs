import test from "node:test";
import assert from "node:assert/strict";
import { analizar, soloLectura } from "../lib/guardia.ts";

delete process.env.OA_SUBAGENTE;

test("un bucle que solo muestra archivos pasa (el caso de la medición de delegar)", () => {
	assert.equal(soloLectura('for f in *.ts; do cat -n "$f"; done'), true);
	assert.equal(soloLectura("for f in lib/*.ts; do echo $f; head -5 $f; done"), true);
});

test("while read y las condiciones con comandos de lectura pasan", () => {
	assert.equal(soloLectura("while read l; do echo $l; done < lista.txt"), true);
	assert.equal(soloLectura("if grep -q x a.txt; then cat a.txt; else echo no; fi"), true);
	assert.equal(soloLectura("{ cat a; cat b; }"), true);
});

test("un bucle o una condición que cambia algo no pasa", () => {
	assert.equal(soloLectura('for f in *.ts; do rm "$f"; done'), false);
	assert.equal(soloLectura("for f in *.ts; do cat $f; done > salida.txt"), false, "el bucle escribe en un archivo");
	assert.equal(soloLectura("if true; then touch x; fi"), false);
	assert.equal(soloLectura("while true; do git commit -m x; done"), false);
	assert.equal(soloLectura("for f in $(rm -rf x); do cat $f; done"), false, "lo de $( ) también se revisa");
	assert.equal(soloLectura("for ((i=0; i<3; i++)); do cat a; done"), false, "ante la duda, no pasa");
});

test("leer de un archivo con < pasa; escribir con > o adentro de <( ) no", () => {
	assert.equal(soloLectura("grep x < a.txt"), true);
	assert.equal(soloLectura("sort < a.txt > b.txt"), false);
	assert.equal(soloLectura("cat a &> b.txt"), false);
	assert.equal(soloLectura("cat <(rm -rf x)"), false);
});

test("lo de adentro de <( ) y >( ) se trata como un comando: no pasa (hallazgo del verificador)", () => {
	assert.equal(soloLectura("cat <(rm cat)"), false);
	assert.equal(soloLectura('cat <(eval "rm -rf x; echo /cat")'), false);
	assert.equal(soloLectura('while read l; do echo $l; done < <(eval "touch x; /cat")'), false);
	assert.equal(soloLectura('cat < <(eval "rm -rf x;/echo")'), false);
	assert.equal(soloLectura("diff <(ls a) <(ls b)"), false, "ante la duda, no pasa");
});

test(">&archivo escribe en un archivo; >&2 solo cambia la salida de lugar", () => {
	assert.equal(soloLectura("echo hola >&salida.txt"), false);
	assert.equal(soloLectura("echo hola >&2"), true);
	assert.equal(soloLectura("cat a 2>&1"), true);
	assert.equal(soloLectura("echo pisado >&2024-notas.md"), false);
	assert.equal(soloLectura("echo x >&1.txt"), false);
	assert.equal(soloLectura("echo hi >&2x"), false);
	assert.equal(soloLectura("echo hi >&2-"), true, "mover y cerrar la salida 2 no escribe en un archivo");
	assert.equal(soloLectura("echo hi >&-"), true, "cerrar la salida no escribe en un archivo");
});

test("lo que ya pasaba sigue igual", () => {
	assert.equal(soloLectura("cat a; cat b"), true);
	assert.equal(soloLectura("cd lib && grep -n x *.ts | head"), true);
	assert.equal(soloLectura("rm a"), false);
	assert.equal(soloLectura("echo hola > a.txt"), false);
});

test("el bloqueo al ayudante que solo lee no le cierra la lectura", async () => {
	const { readFileSync } = await import("node:fs");
	const texto = readFileSync(new URL("../extensions/guardia.ts", import.meta.url), "utf8");
	const ayudante = /const AYUDANTE =\s*"([^"]+)"/.exec(texto)?.[1] ?? "";
	assert.match(ayudante, /use the read/, "el mensaje dice con qué seguir leyendo");
	assert.doesNotMatch(ayudante, /another way/i, "sin el «no busques otra vía» que le cerraba read");
	assert.match(texto, /OA_SUBAGENTE === "1" \? AYUDANTE \+ enTemporal\(\) : PLAN/);
});

test("un comando hecho con la salida de comillas invertidas no pasa como lectura; usarlas como argumento, sí", () => {
	assert.equal(soloLectura("`echo rm -rf x`"), false, "bash correría la salida como comando");
	assert.equal(soloLectura("ls `pwd`"), true);
	assert.equal(soloLectura("git diff `git merge-base HEAD main`"), true);
	assert.equal(soloLectura("ls `touch x`"), false, "lo de adentro se revisa como comando");
});

test("la consola no abre un archivo de claves cuya ruta relativa lleva espacios", () => {
	const frena = (c) => analizar(c).hallazgos.some((h) => h.clave === "archivo de claves");
	for (const c of ['cat "Mis cosas/.env"', "cat 'Mis cosas/.env'", "cat Mis\\ cosas/.env", 'cp "Mis cosas/.env" copia.txt', 'cat < "Mis cosas/.env"', 'head -3 "Mis claves.pem"', 'grep CLAVE "Mis cosas/.env"', 'type "Mis cosas/.env"', 'Get-Content -Path "Mis cosas/.env"', 'source "Mis cosas/.env"']) assert.equal(frena(c), true, c);
	for (const c of ['git commit -m "docs: qué va en config/.env"', 'echo "copia tus datos en Mis cosas/.env"', 'cat "Mis cosas/notas.md"', 'cat "Mis cosas/.env.example"', 'grep "la llave del .key" notas.md', 'node guion.mjs "explica qué es config/.env"']) assert.equal(frena(c), false, c);
});
