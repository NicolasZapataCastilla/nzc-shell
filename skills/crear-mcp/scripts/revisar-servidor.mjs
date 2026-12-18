#!/usr/bin/env node

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { redactSecrets } from "../../../memoriam/pi/private-redaction.js";

const REGLAS = [
	{ nivel: "no-entra", que: "corre programas del equipo", forma: /\bchild_process\b|\b(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\s*\(/ },
	{ nivel: "no-entra", que: "arma código al vuelo", forma: /\beval\s*\(|\bnew\s+Function\s*\(/ },
	{ nivel: "mirar", que: "escribe, borra o mueve archivos", forma: /\b(?:writeFile|appendFile|createWriteStream|rm|rmdir|unlink|rename|mkdir|copyFile|cp|truncate)(?:Sync)?\s*\(/ },
	{ nivel: "mirar", que: "se conecta a la red", forma: /\bfetch\s*\(|\bhttps?\.(?:request|get)\s*\(|\bnew\s+WebSocket\b|\bnet\.(?:connect|createConnection)\b/ },
];

function archivos(carpeta) {
	const r = [];
	for (const d of readdirSync(carpeta, { withFileTypes: true })) {
		if (d.name === "node_modules" || d.name.startsWith(".")) continue;
		const ruta = join(carpeta, d.name);
		if (d.isDirectory()) r.push(...archivos(ruta));
		else if (/\.(?:m?js|cjs|ts|mts|py)$/.test(d.name)) r.push(ruta);
	}
	return r;
}

export function revisarServidor(carpeta) {
	const hallazgos = [];
	const dominios = new Set();
	for (const ruta of archivos(carpeta)) {
		const nombre = relative(carpeta, ruta);
		const lineas = readFileSync(ruta, "utf8").split(/\r?\n/);
		lineas.forEach((linea, i) => {
			if (redactSecrets(linea) !== linea) hallazgos.push({ nivel: "no-entra", donde: `${nombre}:${i + 1}`, que: "tiene una clave escrita (va en el .env de la conexión)" });
			for (const r of REGLAS) if (r.forma.test(linea)) hallazgos.push({ nivel: r.nivel, donde: `${nombre}:${i + 1}`, que: r.que });
			for (const m of linea.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) dominios.add(m[1].toLowerCase());
		});
		lineas.forEach((linea, i) => {
			if (!/\.registerTool\s*\(/.test(linea)) return;
			if (!/readOnlyHint\s*:\s*true/.test(lineas.slice(i, i + 15).join("\n"))) hallazgos.push({ nivel: "mirar", donde: `${nombre}:${i + 1}`, que: "una herramienta sin readOnlyHint: true (escribir es una parada que aprueba la persona)" });
		});
	}
	const paquete = join(carpeta, "package.json");
	if (existsSync(paquete)) {
		const { dependencies = {} } = JSON.parse(readFileSync(paquete, "utf8"));
		for (const [n, v] of Object.entries(dependencies)) if (!/^\d+\.\d+\.\d+$/.test(String(v))) hallazgos.push({ nivel: "mirar", donde: "package.json", que: `${n} sin versión exacta (${v})` });
	}
	const estado = hallazgos.some((h) => h.nivel === "no-entra") ? "no-entra" : hallazgos.length ? "mirar" : "entra";
	return { estado, hallazgos, dominios: [...dominios] };
}

const directo = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (directo) {
	const carpeta = resolve(process.argv[2] ?? ".");
	if (!existsSync(carpeta) || !statSync(carpeta).isDirectory()) {
		console.log(`No existe la carpeta ${carpeta}.`);
		process.exit(2);
	}
	const { estado, hallazgos, dominios } = revisarServidor(carpeta);
	for (const h of hallazgos) console.log(`${h.nivel === "no-entra" ? "✖" : "!"} ${h.donde}: ${h.que}`);
	if (dominios.length) console.log(`Dominios que nombra: ${dominios.join(", ")}`);
	console.log({ entra: "Entra.", mirar: "Mira esto antes de registrarlo.", "no-entra": "No entra." }[estado]);
	process.exit({ entra: 0, mirar: 1, "no-entra": 2 }[estado]);
}
