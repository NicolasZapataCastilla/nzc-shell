#!/usr/bin/env node

const NINGUNA = 100;
const { lineas = [], opciones = [] } = JSON.parse(process.argv[2] ?? "{}");
const salida = process.stdout;
const entrada = process.stdin;
if (!opciones.length || !entrada.isTTY) process.exit(NINGUNA);

const columnas = salida.columns || 80;
const filasDe = (texto) => Math.max(1, Math.ceil([...texto].length / columnas));

let texto = "\x1b[2J\x1b[3J\x1b[H";
let fila = 1;
for (const l of lineas) {
	texto += `${l}\r\n`;
	fila += filasDe(l);
}
texto += "\r\n";
fila += 1;
const filaDe = opciones.map((o, i) => {
	const linea = `  ${i === 0 ? "★" : " "} ${o}`;
	const esta = fila;
	texto += `\x1b[1m${linea}\x1b[0m\r\n`;
	fila += filasDe(linea);
	return esta;
});
texto += "\r\n\x1b[2m  clic o Enter elige · Esc sale\x1b[0m\r\n";

function terminar(codigo) {
	salida.write("\x1b[?1000l\x1b[?1006l");
	try {
		entrada.setRawMode(false);
	} catch {
	}
	process.exit(codigo);
}

salida.write(`${texto}\x1b[?1000h\x1b[?1006h`);
entrada.setRawMode(true);
entrada.resume();
entrada.on("data", (d) => {
	const s = d.toString("utf8");
	if (s === "\x1b" || s === "\x03") return terminar(NINGUNA);
	if (s.includes("\r")) return terminar(0);
	for (const m of s.matchAll(/\x1b\[<(\d+);(\d+);(\d+)M/g)) {
		if (Number(m[1]) !== 0) continue;
		const i = filaDe.indexOf(Number(m[3]));
		if (i >= 0) return terminar(i);
	}
});
