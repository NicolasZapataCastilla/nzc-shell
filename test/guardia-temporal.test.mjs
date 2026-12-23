import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmdirSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analizar, scriptEnTemporal, soloMira } from "../lib/guardia.ts";

const T = mkdtempSync(join(tmpdir(), "oa-verificador-")).replace(/\\/g, "/");
test.after(() => borrar(T, { carpeta: true }));
const enBash = (r) => r.replace(/^([A-Za-z]):\//, (_, d) => `/${d.toLowerCase()}/`);

test("deja correr las comprobaciones que ya trae el proyecto, y ningún otro script suyo", () => {
	for (const c of ["node verificacion/caja.mjs", "node ./test/caja.mjs uno", "python pruebas/total.py", "node scripts/verificar-precios.mjs", "node verificacion/caja.mjs && git status --short"]) assert.equal(scriptEnTemporal(c, T), true, c);
	for (const c of ["node publicar.mjs", "node ../otro/test/x.mjs", "node E:/otro/test/x.mjs", "node test/$X.mjs", "node verificacion/caja.mjs > datos.json", "node scripts/contestar.mjs", "python -c 'print(1)'"]) assert.equal(scriptEnTemporal(c, T), false, c);
	assert.equal(scriptEnTemporal("node verificacion/caja.mjs", ""), false, "en modo Plan sigue sin correr");
});

test("mirar una página pasa: sin pasos en modo Plan; con pasos y fotos solo en la carpeta temporal del verificador", () => {
	const P = "C:/Mis cosas/nzc/config/navegador/mirar.mjs";
	for (const c of [`node "${P}" tienda.html`, `node "/c/Mis cosas/nzc/config/navegador/mirar.mjs" tienda.html --tamano 390x844`, `node "${P}"`]) assert.equal(soloMira(c, P), true, c);
	for (const c of [`node "${P}" tienda.html pasos.mjs`, `node "${P}" tienda.html --salida fotos`, `node "${P}" tienda.html > a.txt`, `node -r ./x.js "${P}" tienda.html`, "node otro/mirar.mjs tienda.html", `node "${P}" tienda*`, `node "${P}" tienda.html && node borrar.mjs`]) assert.equal(soloMira(c, P), false, c);
	assert.equal(scriptEnTemporal(`node "${P}" tienda.html "${T}/pasos.mjs" --salida "${T}/fotos"`, T, T, P), true);
	for (const c of [`node "${P}" tienda.html pasos.mjs`, `node "${P}" tienda.html "${T}/pasos.mjs" --salida fotos`]) assert.equal(scriptEnTemporal(c, T, T, P), false, c);
});

test("un enlace de carpeta que sale de la temporal no sirve para dejar fotos, archivos ni scripts afuera", () => {
	const P = "C:/Mis cosas/nzc/config/navegador/mirar.mjs";
	const afuera = mkdtempSync(join(tmpdir(), "proyecto-ajeno-"));
	const enlaces = [join(T, "enlace"), join(T, "propio")];
	mkdirSync(join(T, "real"));
	symlinkSync(afuera, enlaces[0], "junction");
	symlinkSync(join(T, "real"), enlaces[1], "junction");
	try {
		for (const c of [`node "${P}" tienda.html --salida "${T}/enlace"`, `node "${P}" tienda.html --salida "${T}/enlace/fotos/nuevas"`, `node "${P}" tienda.html "${T}/enlace/pasos.mjs"`, `printf x > ${T}/enlace/a.txt`, `mkdir -p ${T}/enlace/sub`, `node ${T}/enlace/r.mjs`]) assert.equal(scriptEnTemporal(c, T, T, P), false, c);
		for (const c of [`node "${P}" tienda.html --salida "${T}/propio/fotos"`, `printf x > ${T}/real/a.txt`, `mkdir -p ${T}/nueva/sub`]) assert.equal(scriptEnTemporal(c, T, T, P), true, c);
	} finally {
		for (const e of enlaces) rmdirSync(e);
		borrar(afuera, { carpeta: true });
	}
});

test("deja crear y correr scripts dentro de la carpeta temporal", () => {
	const pasan = [
		`printf 'console.log(1)' > ${T}/r.mjs`,
		`cat > ${T}/r.mjs <<'EOF'\nimport { total } from "file:///E:/x/src/caja.js";\nconsole.log(total([]));\nEOF`,
		`node ${T}/r.mjs`,
		`node "${T}/r.mjs" uno dos`,
		`node '${T.replace(/\//g, "\\")}\\r.mjs'`,
		`node ${enBash(T)}/r.mjs`,
		`node ${T}/r.mjs > ${T}/salida.txt 2>&1`,
		`python3 ${T}/r.py`,
		`mkdir -p ${T}/sub`,
		"npm test",
		"git diff abc1234",
	];
	for (const c of pasan) {
		assert.equal(scriptEnTemporal(c, T), true, c);
		assert.deepEqual(analizar(c).hallazgos, [], `la otra revisión de la guardia tampoco lo frena: ${c}`);
	}
});

test("todo lo demás sigue frenado", () => {
	const frenan = [
		`node -e "require('fs').writeFileSync('src/a.js', '')"`,
		"node src/x.mjs",
		`node ${T}/../x.mjs`,
		`node ${T}2/x.mjs`,
		"printf x > src/a.ts",
		`printf x > ${T}/../a.ts`,
		`python - <<'EOF'\nprint(1)\nEOF`,
		`rm ${T}/r.mjs`,
		`NODE_OPTIONS=--require=x node ${T}/r.mjs`,
		`node ${T}/r.mjs && rm -rf src`,
		`mkdir -p src/nueva`,
		"mkdir -p",
		`node ${T}/r.mjs $(touch src/a)`,
		"",
		`node "${T.replace(/\//g, "\\")}\\r.mjs"`,
	];
	for (const c of frenan) assert.equal(scriptEnTemporal(c, T), false, c);
	assert.equal(scriptEnTemporal(`node ${T}/r.mjs`, ""), false, "sin carpeta temporal no deja nada nuevo");
});

test("una ruta que bash transforma (variables, comodines, llaves) no pasa, aunque empiece en la carpeta", () => {
	const frenan = [
		`P=../../x.js; node ${T}/$P`,
		`node "${T}/\${P}"`,
		`node ${T}/.*/x.js`,
		`node ${T}/?.js`,
		`node ${T}/[a].js`,
		`node ${T}/{../../malo,a}.js`,
		`printf x > ${T}/$P`,
		`mkdir ${T}/$P`,
		`node ~/x.js`,
		`node ${T}/x\`echo /../../../../malo\`.js`,
		`printf x > ${T}/x\`echo /../../malo\``,
		`mkdir ${T}/x\`echo /../../malo\``,
	];
	for (const c of frenan) assert.equal(scriptEnTemporal(c, T), false, c);
	assert.equal(scriptEnTemporal(`node ${T}/r.mjs`, T), true, "la ruta común sigue pasando");
	const corta = "C:/Users/NOMBRE~1/AppData/Local/Temp/oa-verificador-x";
	assert.equal(scriptEnTemporal(`node ${corta}/r.mjs`, corta), true, "carpeta temporal con nombre corto");
});
