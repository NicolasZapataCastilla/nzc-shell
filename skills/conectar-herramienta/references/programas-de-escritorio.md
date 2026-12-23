# Desktop programs: design, drawing, 3D and video

These servers change fast: open the official page before registering, trust it over this table, and tell the person if it changed.

| Program | Official server | What it needs | If it does not fit |
| :--- | :--- | :--- | :--- |
| Revit | Yes, Technical Preview: [Read, Write and Experimental](https://help.autodesk.com/cloudhelp/ENU/ADSKMCP-RevitMcp/files/ADSKMCP_RevitMcp_setting_up_revit_mcp_server_html.html). Start with Read | Revit 2027.2 or later, the add-on from the person's Autodesk account, Revit running with a model open. It updates by itself: its version cannot be pinned, say so | Older Revit: export (IFC, schedules to CSV) and work on that |
| AutoCAD | Autodesk's runs only inside its own Assistant; it cannot be connected here | | Community: [puran-water/autocad-mcp](https://github.com/puran-water/autocad-mcp) (MIT), with AutoCAD or AutoCAD LT 2024 or later on Windows, or without AutoCAD writing DXF |
| Rhino and Grasshopper | Yes, from McNeel: [RhinoAI](https://mcneel.github.io/RhinoAI/docs/getting-started/) (MIT) | Rhino 8: package `Rhino-MCP-Platform` in its Package Manager; the `MCPConnect` command in Rhino prints the command and arguments to register | |
| Blender | Yes, from Blender Lab: [blender.org/lab/mcp-server](https://www.blender.org/lab/mcp-server/) | Blender 5.1 or later, its add-on enabled and its server installed. The PyPI package with the same name is another project | |
| DaVinci Resolve | Yes, built in: File, Setup AI Assistants | Resolve Studio 21.1 or later (paid). Read the command from that window | The free edition no longer takes scripts: edit with `ffmpeg` and import the result |
| Photoshop, Illustrator, Premiere, After Effects | Local control was announced by Adobe, not released yet. Its hosted connector works from Adobe's list of assistants, not from here | | Community proof of concept: [mikechambers/adb-mcp](https://github.com/mikechambers/adb-mcp) (MIT). For simple work, a script that makes the image or video without the program |

Another program: search as in step 3 of the skill. If nothing exists, look for its scripting language or its command line before offering `crear-mcp`.

## Before connecting

1. Ask which program, version and edition the person has, or read it from the computer. A server that needs another version is not an option: say it and offer the next column.
2. What only the person can do (sign in, download from their account, accept a license, install an add-on inside the program) is asked in one numbered list, with what they should see at the end.
3. Register the read-only server or hide what writes with `toolExposure`, test it with the program open, and ask it one real question about the open file.

## Changing a file

Permission `escritura` only when the person asked to change or create work in that program, and they approve it with the click of the registration.

1. Save a copy next to the original (`<name>_copia_<date>`), and work on the copy. If the program cannot open a copy, stop and ask.
2. State the units, the scale and the measures before drawing: a wrong unit looks right on screen.
3. Do one step, read it back from the program (measures, layers, count of elements, duration), then the next.
4. Export a view (image or PDF) and look at it before delivering. A successful command is not a finished drawing.
5. Say what was checked and that plans, structures and installations need the review of the professional who signs them.

Tools that run free code inside the program (Python, C#, AutoLISP) can touch any file on the computer: use them only when no specific tool does the job, and show the person what they will do.
