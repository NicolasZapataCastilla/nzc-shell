import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const servidor = new McpServer({ name: "{{NOMBRE}}", version: "0.1.0" });

servidor.registerTool(
	"{{HERRAMIENTA}}",
	{
		title: "{{TITULO}}",
		description: "{{DESCRIPCION_HERRAMIENTA}}",
		inputSchema: { texto: z.string().max(10000).describe("{{ENTRADA}}") },
		annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
	},
	async ({ texto }) => {
		const resultado = texto.split("\n").length;
		return { content: [{ type: "text", text: String(resultado) }] };
	},
);

await servidor.connect(new StdioServerTransport());
