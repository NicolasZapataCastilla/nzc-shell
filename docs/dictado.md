[← Volver al README](../README.md)

# Dictado por voz

Hablarle a nzc-shell en vez de escribir, transcrito en el propio equipo y sin internet, con Handy.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* **Ctrl + Espacio** dentro de nzc-shell empieza a escuchar; otra vez termina, y el texto aparece en el cuadro para revisarlo antes de enviarlo.
* Funciona solo dentro de la ventana de nzc-shell; no cambiar de ventana mientras se habla.
* Handy es un extra del instalador: se elige con su pregunta y queda en modo portátil en `%LOCALAPPDATA%\nzc-shell\handy\`; no guarda el audio y transcribe con el procesador.

## Detalle

### Handy

Transcribe en el propio equipo, sin internet. Herramienta externa usada tal cual: Handy de cjpais, licencia MIT, https://github.com/cjpais/Handy. Funciona también en Mac y Linux; la instalación y el acople de abajo son para Windows.

* **Requiere:** Windows 10 u 11 de 64 bits, el Visual C++ de Microsoft y Vulkan (`vcruntime140.dll` y `vulkan-1.dll` en `System32`), unos 800 MB libres y micrófono.
* **Instalar:** es el extra del dictado del instalador ([docs/instalacion.md](instalacion.md#2-el-instalador)), que corre `config\entorno\handy\instalar.ps1`. Descarga la versión fija, verifica las huellas, instala en modo portátil en `%LOCALAPPDATA%\nzc-shell\handy\` (donde lo busca nzc-shell), baja el modelo, copia `config/entorno/handy/settings_store.json` y crea la regla del firewall (pide permiso de administrador una vez).
* **Versión fija v0.10.0** (`Handy_0.10.0_x64-setup.exe`, SHA256 `d4c02386d6b4b2a8ef8e53a7ce5c6c417d554005e91b3529def3920e0e786d03`, igual al de winget), en **modo portátil** (`/S /PORTABLE /D=<carpeta>`): ajustes, modelos e historial en `Data\` junto al programa, sin registro de Windows ni `%APPDATA%`.
* **Modelo: Parakeet TDT 0.6B v3** (`parakeet-tdt-0.6b-v3-Q8_0.gguf`, 740 MB, SHA256 `5859f77944efcd8eafa23a6350731960b2b55b2203df51f319665c807d802cc7`, repositorio `handy-computer/parakeet-tdt-0.6b-v3-gguf`, revisión `85ac09ea12fc4b1112fa76810059364bc6adc9de`), en `Data\models\`. Reconoce 25 idiomas, español incluido. El "recomendado" de Handy (`parakeet-unified-en-0.6b`) solo entiende inglés: no usarlo.
* **Transcribir con el procesador, no con la tarjeta gráfica** (`transcribe_accelerator: "cpu"`). Con "auto", Handy elige la tarjeta (Vulkan) y en una RTX 3060 tardó de 4,6 a 9,3 s por frase; con el procesador (Ryzen 5 3600), 0,16 s por frase de 1,5 s de audio.

### Sin internet

Handy solo se conecta por tres vías: buscar actualizaciones, corrección con IA por API y descarga de modelos. Las actualizaciones van apagadas en ajustes (`update_checks_enabled: false`) y bloqueadas con `HANDY_DISABLE_UPDATER=1`; la corrección con IA viene apagada; el modelo se descarga a mano. Solo WebView2 (el componente de Microsoft que dibuja sus ventanas, el mismo de Teams u Outlook) se conecta a servidores de Microsoft, y eso no se bloquea. Además, la **regla del firewall** "Handy sin internet (organizacion agentica)" le prohíbe a `handy.exe` toda salida (se ve con `netsh advfirewall firewall show rule name="Handy sin internet (organizacion agentica)"`).

### Otros ajustes

En `settings_store.json`: sin arranque con Windows, abre oculto (solo el ícono junto al reloj), **no guarda el audio** de los dictados (`recording_retention_period: "never"`), conserva el texto de los últimos 5 en `Data\history.db`, descarga el modelo de memoria tras 15 minutos sin uso y va **sin atajos globales** (`keyboard_implementation: "none"`, el modo oficial para que otro programa lo active).

### Acople con nzc-shell

`extensions/dictado.ts` y `lib/dictado.ts`. Al abrir nzc-shell en la terminal (no con `pi -p`), un PowerShell breve abre en su propia consola oculta un vigilante que abre Handy si no está abierto (con `HANDY_DISABLE_UPDATER=1`), anota el número de proceso de Pi en `dictado-sesiones\` de la carpeta de Pi de nzc-shell, espera a que Pi termine (también si se cierra la ventana con la X) y, si no queda otro entorno abierto, cierra Handy. Se lanza así porque Node no puede abrir un PowerShell separado sin consola y un hijo normal muere al cerrarse la terminal.

**Ctrl+Espacio** dentro de nzc-shell le manda a Handy `--toggle-transcription`: un toque empieza a escuchar, otro termina, y el texto se pega en el cuadro del chat para revisarlo antes de enviarlo. La barra muestra "● Escuchando…" y "Transcribiendo…". Fuera de nzc-shell, Ctrl+Espacio no hace nada; mientras se habla no hay que cambiar de ventana. Con Handy instalado, el cuadro vacío dice "o Ctrl+Espacio para dictar" y el pie del panel izquierdo, "Dictar por voz: Ctrl+Espacio".

### Cómo se quita

`nzc desinstalar` quita Handy con la carpeta de nzc-shell y su regla del firewall (pide permiso de administrador). A mano: cerrar nzc-shell; borrar `%LOCALAPPDATA%\nzc-shell\handy\` y la carpeta `dictado-sesiones\` de la carpeta de Pi de nzc-shell; quitar la regla del firewall como administrador (`netsh advfirewall firewall delete rule name="Handy sin internet (organizacion agentica)" program="$env:LOCALAPPDATA\nzc-shell\handy\handy.exe"`, en PowerShell; solo la de ese programa, porque la de otra instalación de Handy hecha con nzc-shell lleva el mismo nombre); y, para sacarlo del código, borrar `extensions/dictado.ts` y `lib/dictado.ts` con sus usos en `explorador.ts`, `guia.ts` y `ajustes.ts`.
