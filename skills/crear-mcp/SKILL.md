---
name: crear-mcp
description: Builds the person's own local MCP server, read-only by default, from a reviewed template, tested without AI and registered as a connection that starts off. Use when an own tool is used constantly, when no existing MCP server fits a tool to connect, or when the person asks to create an MCP server. Not for connecting an existing server; that is `conectar-herramienta`.
---

# Crear un MCP propio

Goal: a small local MCP server that does one read-only job, passed its review and its test, registered as a connection. Creating one is a stop the person approves. Work in this order and stop at the first step that fails.

1. **Agree on it first.** Tell the person in three lines: what the server would do (each tool, one line), that it only reads, and which keys it needs (names only). Write nothing until they approve. Writing (publish, delete, send, charge) stays out unless the person responsible for that area asks for it; then it is its own tool with `readOnlyHint: false` and `destructiveHint` set honestly.
2. **Register the connection** with `conexiones` `crear` (via `mcp`, permiso `lectura`, the key names, and `mcp`: `{"command": "node", "args": ["{{CARPETA}}/servidor/servidor.mjs"]}`; `{{CARPETA}}` becomes the connection folder on each computer, so it works on any of them). Keys go only in its `.env`, named in `env` as `${NOMBRE}`. The person approves with a click and it starts off.
3. **Write the server** in the `servidor` folder inside that connection folder, from the template in [references/molde/](references/molde/): `servidor.mjs`, `probar.mjs`, `package.json` (versions pinned exactly as there) and `gitignore` saved as `.gitignore`. Write each file with the file-writing capability, filling every `{{...}}`:
   * one `registerTool` per read-only task, each with a `description` that says what it returns, an `inputSchema` with limits (`max`, `enum`), and `annotations` with `readOnlyHint: true`;
   * when it comes from an own tool, move the script's logic into the tool's function; the input arrives as arguments and the result goes back as text;
   * read keys from `process.env`, never from a file and never written in the code;
   * reach only the domains the job needs, over HTTPS.
4. **Review it** with `node scripts/revisar-servidor.mjs <servidor folder>` ([revisar-servidor.mjs](scripts/revisar-servidor.mjs)): without AI, it stops on running programs, code built at run time and written keys, and lists writes to files, network domains, tools without `readOnlyHint: true` and loose versions. With "No entra", fix it or drop it; with "Mira esto", tell the person each point and continue only with their yes.
5. **Install and test without AI:** in the `servidor` folder run `npm install --ignore-scripts` and then `node probar.mjs`. Put one example input and an expected text per tool in its `EJEMPLOS`. At most 3 rounds of fixing.
6. **Test the connection** with `conexiones` `probar`: the environment starts the server, greets it and counts its tools. Then tell the person it is turned on with `/mcps` when a request needs it, and that the `servidor` folder is saved with the project like any other file (its `node_modules` stays out).

Hard limits: no keys in any file other than `.env`; no tool that writes without the approval of the person responsible; never skip the review or the test.
