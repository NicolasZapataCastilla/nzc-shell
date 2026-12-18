import { createInterface } from "node:readline";

const responder = (id, result) => process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`);

createInterface({ input: process.stdin }).on("line", (renglon) => {
	let m;
	try {
		m = JSON.parse(renglon);
	} catch {
		return;
	}
	if (m.method === "initialize") responder(m.id, { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "pensar-falso", version: "1.0.0" } });
	if (m.method === "tools/list") responder(m.id, { tools: [{ name: "pensar", description: "Piensa un problema paso a paso", inputSchema: { type: "object", properties: {} } }] });
});
