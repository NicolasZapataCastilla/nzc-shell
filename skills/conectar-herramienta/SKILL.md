---
name: conectar-herramienta
description: Register and test a connection to an external tool (GitHub, Cloudflare, an AI API, an invoicing provider, etc.) for the current project or for the general level, without ever storing or showing keys. First searches whether an MCP server already exists and reviews it before adopting it. Also covers controlling desktop programs (Revit, AutoCAD, Rhino, Blender, Photoshop, DaVinci Resolve). Use when the person asks to connect, integrate, link or control a tool, service or program.
---

# Conectar una herramienta

Goal: a registered connection, without keys, with a test that passes. Never build what already exists. Work in this order and stop at the first step that fails.

1. **Place.** Connections live where the session works: the current project (its common part) or, outside a project, the general level. A connection is only active in its own place.
2. **Already there?** Run `conexiones` with `listar`. If it exists, go to step 7.
3. **Search for an existing MCP server first.** A program installed on the computer (design, drawing, 3D, video): read [references/programas-de-escritorio.md](references/programas-de-escritorio.md) first; it says which ones have an official server, what each needs and how to change a file without risk. For the rest, search in this order (a few searches, not more):
   * the provider's current official documentation: does it publish an official MCP server?
   * the official MCP Registry, with `fetch_content` on `https://registry.modelcontextprotocol.io/v0.1/servers?search=<tool>&limit=10`. Each entry has `name` (the publisher's reversed domain, such as `io.github.owner/...` or `com.company/...`), `description`, `repository`, `version` and `packages` (with `identifier`, `version`, `transport` and `environmentVariables`);
   * well-known repositories on GitHub (stars, recent commits, license, who maintains it).

   Prefer, in this order: the provider's official server, a registry entry whose publisher matches the provider, a well-maintained community server.
4. **Review before adopting it.** An MCP server runs code on this computer with the person's keys:
   * read its README and the entry point of its code; check the license. To read a package's code, download it into a new temporary folder made with `mktemp -d` and fetch it there with its install scripts off (`npm pack <package>@<version> --ignore-scripts`), without deleting any folder first: a fresh folder needs no cleanup, and a delete makes the guard ask the person about something that has no way back;
   * list what it can do and the keys it needs; ask only for the least privilege;
   * pin the exact version (`package@1.2.3`; never `latest` or an unpinned package);
   * start read-only; writing is registered as `escritura` only when the person asked for it; hide destructive tools with `toolExposure` (for example `"delete_*": "hidden"`);
   * watch for anything that sends data to a third party.

   `crear` (step 6) also reads the code of that exact version and refuses one with a trap or without an exact version. Do not work around it: say why and look for another server.

   Tell the person in two or three lines what you found: official or community, version, what it can do. If anything is doubtful, do not adopt it and say why.
5. **If no MCP server fits**, use the least dangerous other way, in this order: API, export, read-only copy. Use `cli` only when a program already signed in on the computer does the job (for example `gh`). If none is enough, tell the person that no MCP server exists for this yet and offer to build their own, read-only, with the `crear-mcp` skill; build it only if they approve.
6. **Register** with `conexiones` `crear`: nombre, descripcion, via, permiso, claves (only the NAMES), como_conseguir, renovar, prueba (a harmless read; a local MCP server needs none, because the environment starts it, greets it and counts its tools), mcp (for an MCP server: its configuration with the pinned version) and, for read-only, escritura_debe_fallar when it can be checked safely. The person approves with a click. An MCP server starts off: it is turned on with `/mcps` or with `prender_mcp` when a request needs it.
7. **Keys.** Never ask for, open, print or write a key. If `listar` says a key is missing, tell the person: copy `.env.example` to `.env` in that connection folder and paste the value (CREDENCIALES.md explains where to get it).
8. **Test** with `conexiones` `probar`. If it fails, read the message, fix the registration once and test again. **At most 3 attempts**; then stop and report what failed.

Never: put a key in any file other than `.env`, run git with `--no-verify`, use a read-only connection to write, or adopt an MCP server you did not review.
