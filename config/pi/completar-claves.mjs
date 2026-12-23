import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = resolve(dirname(fileURLToPath(import.meta.url)), "mcp-base.json");

const leer = (archivo) => JSON.parse(readFileSync(archivo, "utf8").replace(/^﻿/, ""));
const escribir = (archivo, datos) => writeFileSync(archivo, `${JSON.stringify(datos, null, 2)}\n`);

function paquete(s) {
	const arg = (Array.isArray(s?.args) ? s.args : []).find((a) => typeof a === "string" && !a.startsWith("-"));
	return arg ? arg.replace(/^(@?[^@]+)@.*$/, "$1") : undefined;
}

export function completarClaves(carpetaPi, base = BASE) {
	const hecho = [];
	const ajustes = join(carpetaPi, "settings.json");
	if (existsSync(ajustes)) {
		const s = leer(ajustes);
		const lista = Array.isArray(s.defaultTools) ? s.defaultTools : undefined;
		const conSignos = !lista || lista.every((x) => typeof x === "string" && /^[+-]/.test(x));
		const nombre = conSignos ? "+tool_search" : "tool_search";
		if (!lista?.some((x) => x === "+tool_search" || x === "tool_search")) {
			s.defaultTools = [...(lista ?? []), nombre];
			escribir(ajustes, s);
			hecho.push("settings.json: búsqueda de herramientas en defaultTools");
		}
		if (s.collapseChangelog === undefined) {
			s.collapseChangelog = true;
			escribir(ajustes, s);
			hecho.push("settings.json: la lista de cambios de una versión nueva en una línea");
		}
	}
	const web = join(carpetaPi, "web-search.json");
	if (existsSync(web)) {
		const w = leer(web);
		if (w.toolExposure === undefined || w.toolActivation === undefined) {
			w.toolExposure ??= "deferred";
			w.toolActivation ??= "none";
			escribir(web, w);
			hecho.push("web-search.json: herramientas web diferidas");
		}
	}
	const mcp = join(carpetaPi, "mcp.json");
	if (existsSync(mcp) && existsSync(base)) {
		const m = leer(mcp);
		const propios = leer(base).mcpServers ?? {};
		const quitados = Object.keys(propios).filter((n) => {
			const s = m.mcpServers?.[n];
			return s && s.command === propios[n].command && paquete(s) && paquete(s) === paquete(propios[n]);
		});
		if (quitados.length) {
			for (const n of quitados) delete m.mcpServers[n];
			escribir(mcp, m);
			hecho.push(`mcp.json: ${quitados.join(", ")} pasa a nzc-shell, apagado al abrir`);
		}
	}
	return hecho;
}

if (process.argv[2]) {
	const hecho = completarClaves(process.argv[2]);
	console.log(hecho.length ? `Claves sumadas: ${hecho.join("; ")}` : "Claves de nzc-shell al día");
}
