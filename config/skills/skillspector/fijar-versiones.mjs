#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const python = process.argv[2];
if (!python) {
	console.log("Uso: node config/skills/skillspector/fijar-versiones.mjs <python de nzc-shell probado>");
	process.exit(1);
}
const congelado = execFileSync(python, ["-m", "pip", "freeze", "--all"], { encoding: "utf8" })
	.split(/\r?\n/)
	.map((l) => /^([A-Za-z0-9._-]+)==(\S+)$/.exec(l.trim()))
	.filter((m) => m && !["pip", "setuptools", "wheel"].includes(m[1].toLowerCase()));

const lineas = ["# Versiones probadas de SkillSpector y de todo lo que necesita, con sus huellas de PyPI.", "# Las escribe fijar-versiones.mjs; las instala ../instalar-skillspector.mjs."];
for (const [, nombre, version] of congelado) {
	const respuesta = await fetch(`https://pypi.org/pypi/${nombre}/${version}/json`);
	if (!respuesta.ok) throw new Error(`PyPI no tiene ${nombre} ${version} (${respuesta.status})`);
	const huellas = [...new Set((await respuesta.json()).urls.map((u) => u.digests.sha256))].sort();
	lineas.push(`${nombre}==${version} \\`, ...huellas.map((h, i) => `    --hash=sha256:${h}${i < huellas.length - 1 ? " \\" : ""}`));
}
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "requisitos.txt"), `${lineas.join("\n")}\n`);
console.log(`${congelado.length} paquetes fijados en requisitos.txt.`);
