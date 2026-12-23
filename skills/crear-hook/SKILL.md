---
name: crear-hook
description: Creates or changes a hook, a hard rule enforced by code on every action without spending tokens (block a kind of command, check something after each edit, warn before a step). Use when something must always be followed, stopped or checked automatically, or a hook is out of date.
---

# Crear un hook

Goal: a rule enforced by code, tested, and easy to turn off. A hook runs with all the permissions of this computer, so it always needs the person's approval.

1. **Is it really a hook?** It must hold every time and code must be able to check it; what needs judgment is a skill (`crear-skill`). See the hooks the environment already has (`docs/referencia.md`, section "Hooks"): if one covers it, say so and stop. If it comes from a mistake in `<learned>`, read it with `aprendido` (listar): that is the case it must stop.
2. **Pick the narrowest event** (`docs/extensions.md` of Pi): `tool_call` to stop or ask before a tool runs, `tool_result` to check what a tool returned, `input` for what the person writes, `before_agent_start` to add a short rule to each request, `session_start` for checks when opening.
3. **Write it** as one `.ts` file named after the rule in 2 to 4 words (`avisar-precios.ts`):
   * a header comment: what it enforces, its event and how to remove it;
   * plain code, without calling a model;
   * when it stops something, a message in Spanish with why and what to do instead.
4. **Test it before saving,** in a new temporary folder: a `<name>.prueba.mjs` next to it, run with `node --test`, with one case that must pass and one that must be stopped. Then `node scripts/probar-carga.mjs <file>` ([scripts/probar-carga.mjs](scripts/probar-carga.mjs)) must answer "carga bien": a hook that does not load keeps the whole environment from opening, so it does not get saved until the tests and this check pass.
5. **Save both files with the person's click:** all their projects, `%USERPROFILE%\.organizacion-agentica\agent\extensions\`; one project, its `.pi\extensions\` (Pi loads it only in a trusted folder). Write them with the file-writing capability: the permission window is the click.
6. **Close:** if it came from a mistake, mark it with `aprendido` (resuelto, its id and the hook's name). Tell the person it starts after /ayuda → Ayuda → Recargar nzc-shell, and that «🧩 Skills y hooks» is where they test it, improve it or turn it off.

**One from outside** (GitHub, another person) comes in only with `traer_de_fuera`: download it to a new temporary folder without running it, `revisar`, read all of it, and `guardar`. What it does not let in is never copied by hand.

**To improve one,** read it and its test, say what fails or no longer applies and the exact change, and change only what the person approves. Add the case that failed to its test, then steps 4 to 6. The previous version is kept: the person can go back from the menu.

Never: a hook that sends data outside the computer, reads `.env` files or keys, or weakens one of the environment's own hooks.
