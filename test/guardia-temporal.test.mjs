import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analizar, scriptEnTemporal } from "../lib/guardia.ts";

const T = mkdtempSync(join(tmpdir(), "oa-verificador-")).replace(/\\/g, "/");
test.after(() => borrar(T, { carpeta: true }));
const enBash = (r) => r.replace(/^([A-Za-z]):\//, (_, d) => `/${d.toLowerCase()}/`);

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
