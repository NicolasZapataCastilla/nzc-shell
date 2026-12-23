---
name: crear-skill
description: Creates or improves a skill, a SKILL.md package of instructions the agent loads only when its task appears. Use when the person asks to create, write, save or improve a skill, or says they keep asking for the same thing.
---

# Crear una skill

Goal: a short skill that makes the agent do one job the way this person wants, tried on a real case, and easy to improve later.

| Situation | What to do |
| :--- | :--- |
| A skill already covers it | Improve that one (below) |
| It failed before (a mistake in `<learned>`, or the person just corrected you) | Start from it: the skill exists to prevent that failure. Use `aprendido` (listar) for the detail |
| One request with no steps or rules of its own | A saved /command is lighter: the `recetario` tool |
| It must hold every time and code can check it | A hook: skill `crear-hook` |
| It needs another program | Connect it: skill `conectar-herramienta` |

## Create

1. **Agree on the job** in at most two questions, only for what the request and memory (`mem_search`) do not answer: what it delivers, when it applies, what the person never wants. If the job does not fit in one sentence, it is two skills. If the person asked for it, create it without asking whether it is needed.
2. **Look for one first** among the available skills, then in https://github.com/anthropics/skills and https://github.com/badlogic/pi-skills. One from outside comes in only with `traer_de_fuera`: download it to a new temporary folder without running anything, `revisar`, read all of it, tell the person each point, and `guardar`. With "no-entra" do not use it, say why and offer to write a new one. Once saved, adapt it to this person as in Improve.
3. **Write it** with [references/molde.md](references/molde.md), following [references/como-escribirla.md](references/como-escribirla.md). Name it after the job in 2 to 4 words (`ordenar-facturas`: not `facturas`, not `ayudante-para-ordenar-las-facturas`). Aim for 200 to 450 words.
4. **Save it with the person's click.** All their projects: `%USERPROFILE%\.organizacion-agentica\agent\skills\<name>\`. Only this project: `.agents\skills\<name>\`. If the person already said where, or the lesson is clearly of one project, do not ask. Write each file with the file-writing capability: the permission window it opens is the click.
5. **Try it now, once,** in this conversation and without helpers: read the saved skill and do one real request with it from start to finish. Compare the result with what the person wanted and with the failure it should prevent; correct the skill in one round. Without a real case, say it is untried.
6. **Close:** if it came from a mistake, mark it with `aprendido` (resuelto, its id and the skill's name). Tell the person in two lines what it does, that it loads after /ayuda → Ayuda → Recargar nzc-shell, and that «🧩 Skills y hooks» is where they read it, improve it or turn it off.

## Improve

1. Read the whole skill, every file it links and the open mistakes that name it (`aprendido`, listar). Check that what it says is still true: paths, commands, versions, models, and the person's preferences.
2. Show a short list first: what fails or is out of date and the exact change for each point. Change only what the person approves.
3. Keep the author's intent, rules and trigger words. Fix the rule that failed instead of adding another beside it; remove what no longer applies; move long detail to `references/`. Ask when a rule is ambiguous.
4. Save it where it lives, try it as in step 5 and close as in step 6. The previous version is kept: the person can go back from the menu.

Hard limits: no keys or personal data in a skill, and nothing written in the product's own `skills\` folder unless the person asks for it.
