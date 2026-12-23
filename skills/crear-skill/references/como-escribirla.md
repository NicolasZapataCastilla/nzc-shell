# How to write a skill

A skill is an instruction another model follows, not an article for people. Write only what a good model would not do well on its own.

## Description

It is the only part always in context, so every word is paid on every request.

* One short phrase with what it delivers, never its steps: a model that reads a summary of the steps follows the summary and does not open the skill.
* Then "Use when" with the situations and words that trigger it, one per distinct situation. Aim for 350 characters, never over 1024.
* If the `description` would have the same trigger words as another skill, merge them or say what sets it apart: "Not for <the neighbouring task>: use `<the other skill>`".
* If only the person will call it by name (`/skill:<name>`), add `disable-model-invocation: true`: its description leaves the context.
* `name`: lowercase letters, numbers and single hyphens, up to 64 characters, the same as its folder.

## Body

* Short numbered steps, each with how to know it came out well.
* Write each rule as what to do and why. Keep a prohibition only as a hard limit, next to what to do instead.
* Give each rule the form that prevents its failure: something forgotten becomes a slot in the template; a wrong shape is fixed by showing the right one; something that depends becomes a table "situation, what to do".
* What a glance at the project answers (scripts, options, folders) stays there: a copy goes stale.
* Describe the capability ("run the tests"), not one program's tool name, and leave out patches for what one model gets wrong.
* General wording: no client names, data or examples. The person's preferences go in as rules.

## Files

* `references/`: detail that is not always needed, one level deep, each file linked from the step that uses it.
* `scripts/`: what is mechanical and repeats, called through its interpreter (`node scripts/x.mjs`, `bash scripts/x.sh`).
