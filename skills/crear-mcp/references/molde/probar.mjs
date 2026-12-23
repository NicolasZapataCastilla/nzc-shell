import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { fileURLToPath } from "node:url";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const EJEMPLOS = { "{{HERRAMIENTA}}": { entrada: { texto: "uno\ndos\ntres" }, espera: "3" } };

const cliente = new Client({ name: "probar", version: "0.1.0" });
await cliente.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL("./servidor.mjs", import.meta.url))] }));
let fallas = 0;
const { tools } = await cliente.listTools();
for (const h of tools) {
	if (h.annotations?.readOnlyHint !== true) {
		console.log(`✖ ${h.name}: no dice readOnlyHint: true`);
		fallas++;
	}
	const ejemplo = EJEMPLOS[h.name];
	if (!ejemplo) {
		console.log(`✖ ${h.name}: sin ejemplo en EJEMPLOS`);
		fallas++;
		continue;
	}
	const r = await cliente.callTool({ name: h.name, arguments: ejemplo.entrada });
	const texto = (r.content ?? []).map((p) => p.text ?? "").join("\n");
	if (r.isError || !texto.includes(ejemplo.espera)) {
		console.log(`✖ ${h.name}: respondió ${JSON.stringify(texto).slice(0, 200)}`);
		fallas++;
	} else console.log(`✔ ${h.name}`);
}
await cliente.close();
console.log(fallas ? `${fallas} con falla` : `${tools.length} herramientas, todas bien`);
process.exit(fallas ? 1 : 0);
