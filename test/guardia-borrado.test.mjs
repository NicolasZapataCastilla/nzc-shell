import test from "node:test";
import assert from "node:assert/strict";
import { analizar, soloLectura } from "../lib/guardia.ts";

const nivel = (comando) => analizar(comando).hallazgos.find((h) => h.clave === "rm -r")?.nivel;

test("borrar la raíz, la carpeta personal o todo lo de aquí, también con una sustitución pegada", () => {
	for (const c of ["rm -rf /", "rm -rf ~", "rm -rf /`echo`", 'rm -rf "/"`echo`', "rm -rf ~`echo`", "rm -rf /``", "rm -rf /*`echo`", "rm -rf /`echo", "rm -rf /$(echo)"]) assert.equal(nivel(c), "bloqueo", c);
	for (const c of ["rm -rf .", "rm -rf .`echo`", "rm -rf *`echo`"]) assert.equal(nivel(c), "siempre", c);
});

test("un destino común se pregunta; con una sustitución o una variable, se pregunta siempre (también en YOLO)", () => {
	assert.equal(nivel("rm -rf build"), "preguntar");
	for (const c of ["rm -rf build`echo`", "rm -rf `echo dir`", 'rm -rf "/$(echo $(echo))"', "rm -rf $(echo dir)/build", "rm -rf /`echo \\`echo\\``", "rm -rf /$x", "rm -rf /$" + "{x:-}"]) assert.equal(nivel(c), "siempre", c);
});

const masAlto = (comando) => {
	const niveles = analizar(comando).hallazgos.map((h) => h.nivel);
	return ["bloqueo", "siempre", "preguntar"].find((n) => niveles.includes(n));
};
const bs = "\\";

test("un destino que se decide al correr se pregunta siempre: cmd, PowerShell, xargs y find", () => {
	for (const c of [
		`cmd /c rd /s /q %SystemDrive%${bs}`,
		"cmd /c rd /s /q %USERPROFILE%",
		`cmd /c del /s /q %TEMP%${bs}x`,
		'powershell -Command "Remove-Item -Recurse -Force (Get-PSDrive C).Root"',
		'powershell -Command "Remove-Item -Recurse -Force ./build (Join-Path $x y)"',
		`powershell -Command "Get-ChildItem C:${bs} | Remove-Item -Recurse -Force"`,
		"echo / | xargs rm -rf",
		"ls | xargs rm -rf",
		"xargs rm -rf build",
		"ls | xargs -n 1 rm -rf",
		"ls | xargs -I {} rm -rf {}",
		"find / -exec rm -rf {} +",
		"find / -delete",
		"find / -name '*.log' -delete",
		"find C:/ -delete",
		"find /c -type f -delete",
		"find -L / -exec rm -rf {} +",
	])
		assert.equal(masAlto(c), "siempre", c);
});

test("lo común sigue igual: la raíz escrita se bloquea y un destino a la vista se pregunta", () => {
	for (const c of [`cmd /c rd /s /q C:${bs}`, `powershell -Command "Remove-Item -Recurse -Force C:${bs}"`]) assert.equal(masAlto(c), "bloqueo", c);
	for (const c of [
		"cmd /c rd /s /q build",
		'powershell -Command "Remove-Item -Recurse -Force build"',
		"find . -name node_modules -type d -exec rm -rf {} +",
		"find . -name '*.tmp' -delete",
		"find build -delete",
		"rm -rf build",
	])
		assert.equal(masAlto(c), "preguntar", c);
});

test("detrás de un envoltorio con opciones que llevan valor, el programa se sigue viendo", () => {
	for (const c of [
		"sudo -u root rm -rf /",
		"sudo --user root rm -rf /",
		"doas -u root rm -rf /",
		"nice -n 10 rm -rf /",
		"env -u X rm -rf /",
		"env -C /tmp rm -rf /",
		'env -S "rm -rf /"',
		"timeout 5 rm -rf /",
		"timeout -s KILL 5 rm -rf /",
		"timeout -k 1 --preserve-status 5 rm -rf /",
		"stdbuf -o0 rm -rf /",
		"stdbuf -o 0 -e 0 rm -rf /",
		"time -o t.txt rm -rf /",
		"exec -a otro rm -rf /",
		"sudo -u root nice -n 5 timeout 9 rm -rf /",
	])
		assert.equal(masAlto(c), "bloqueo", c);
	assert.equal(masAlto("sudo -u root git reset --hard"), "siempre");
	assert.equal(masAlto("sudo rm -rf /"), "bloqueo");
	for (const c of ["nice rm -rf build", "env FOO=1 rm -rf build", "timeout 5 rm -rf build"]) assert.equal(masAlto(c), "preguntar", c);
	for (const c of ["timeout 5 npm test", "stdbuf -oL ls", "sudo -u www cat archivo"]) assert.equal(masAlto(c), undefined, c);
});

test("opciones agrupadas de un envoltorio y puntos de partida de find que se deciden al correr", () => {
	for (const c of [
		"sudo -Eu root rm -rf /",
		"sudo -iu root rm -rf /",
		"sudo -uroot rm -rf /",
		"sudo --user=root rm -rf /",
		"doas -nu root rm -rf /",
		"doas -a bsdauth rm -rf /",
		"env -iu X rm -rf /",
		"env -vS 'rm -rf /'",
		"env -Srm\\ -rf\\ /",
		"nice -n10 rm -rf /",
	])
		assert.equal(masAlto(c), "bloqueo", c);
	for (const c of ["ls | xargs -0I {} rm -rf {}", "find $DIR -delete", 'find "$DIR" -exec rm -rf {} +', "find `pwd` -delete", "find -- / -delete", "find -- / -exec rm -rf {} +"]) assert.equal(masAlto(c), "siempre", c);
	for (const c of ["nice -10 rm -rf build", "stdbuf -oL -eL rm -rf build", "sudo -E rm -rf build", "find -- . -name '*.tmp' -delete"]) assert.equal(masAlto(c), "preguntar", c);
});

test("$( ) sin comillas, splatting de PowerShell, más envoltorios y -Recurse:$true", () => {
	for (const c of ["find $(pwd) -delete", "find $(echo /) -exec rm -rf {} +", "find $(echo $(pwd)) -delete", 'powershell -Command "Remove-Item @p -Recurse -Force"', 'powershell -Command "Remove-Item -Recurse @args"', "parallel rm -rf ::: build"])
		assert.equal(masAlto(c), "siempre", c);
	for (const c of [
		"setsid rm -rf /",
		"setsid -f rm -rf /",
		"ionice -c3 rm -rf /",
		"ionice -c 3 -n 7 rm -rf /",
		"chrt 1 rm -rf /",
		"chrt -f 10 rm -rf /",
		"parallel rm -rf ::: /",
		"parallel -j 4 rm -rf ::: /",
		`powershell -Command "Remove-Item -Recurse:$true C:${bs}"`,
		`powershell -Command "Remove-Item -r:$true -Force C:${bs}"`,
		"rm -rf $(echo)/",
	])
		assert.equal(masAlto(c), "bloqueo", c);
	for (const c of ["echo $(echo \")\"; rm -rf /)", "echo $(echo ')'; rm -rf /)", "echo $(case x in a) rm -rf / ;; esac)", `powershell -Command "echo $(echo ')'; Remove-Item -Recurse C:${bs})"`]) assert.equal(masAlto(c), "bloqueo", c);
	assert.equal(masAlto("ls $(echo \")\"; git reset --hard)"), "siempre");
	for (const c of ["echo $(echo \")\"; rm -rf /)", "ls $(echo \")\"; git reset --hard)"]) assert.equal(soloLectura(c), false, c);
	assert.equal(masAlto("echo $(rm -rf /)"), "bloqueo");
	assert.equal(masAlto("ls $(git reset --hard)"), "siempre");
	for (const c of ["rm -rf node_modules/@types", "find . -name '*.tmp' -delete", "chrt 1 rm -rf build", "ionice -c3 rm -rf build"]) assert.equal(masAlto(c), "preguntar", c);
	for (const c of ["ls $(pwd)", "echo $((1 + 2))", "ionice -c3 npm test", 'powershell -Command "Get-ChildItem @p"']) assert.equal(masAlto(c), undefined, c);
});

test("sudo -h equipo, opciones largas abreviadas y las opciones de sudo que faltaban", () => {
	for (const c of [
		"sudo -h equipo rm -rf /",
		"sudo -h equipo -u root rm -rf /",
		"sudo -u root -h equipo rm -rf /",
		"sudo --us root rm -rf /",
		"sudo --u root rm -rf /",
		"sudo --use=root rm -rf /",
		"sudo --ho equipo rm -rf /",
		"sudo --host equipo rm -rf /",
		"sudo --host=equipo rm -rf /",
		"sudo -c clase rm -rf /",
		"sudo -a tipo rm -rf /",
		"sudo --login-c clase rm -rf /",
		"sudo --auth-type tipo rm -rf /",
		"env --sp 'rm -rf /'",
		"env --un X rm -rf /",
		"timeout --sig KILL 5 rm -rf /",
		"stdbuf --out 0 rm -rf /",
		"nice --adj 5 rm -rf /",
		"time --output-file t.txt rm -rf /",
		"time --out t.txt rm -rf /",
		"chrt -U 5 10 rm -rf /",
		"chrt --clamp-max 5 10 rm -rf /",
	])
		assert.equal(masAlto(c), "bloqueo", c);
	for (const c of ["sudo --login rm -rf /", "sudo -h equipo FOO=1 rm -rf /", "sudo -hequipo rm -rf /"]) assert.equal(masAlto(c), "bloqueo", c);
	assert.equal(masAlto("sudo -h equipo rm -rf build"), "preguntar");
	for (const c of ["sudo -h", "sudo -h equipo ls", "sudo --us root ls"]) assert.equal(masAlto(c), undefined, c);
});

test("la expansión retardada y las variables de cmd que no son %VARIABLE%", () => {
	for (const c of [
		"cmd /v:on /c 'set X=build & rd /s /q !X!'",
		"cmd /v:on /c 'rd /s /q !X!'",
		"cmd /c 'rd /s /q %%d'",
		"cmd /c 'rd /s /q %~fd'",
		"cmd /c 'rd /s /q %1'",
		"cmd /c 'rd /s /q %~dp0'",
		"cmd /c 'del /s /q %*'",
		"rd //s //q !X!",
	])
		assert.equal(masAlto(c), "siempre", c);
	for (const c of ["cmd /c 'rd /s /q build'", "cmd /c 'rd /s /q ¡hola!'", "rm -rf 100%"]) assert.equal(masAlto(c), "preguntar", c);
});


test("el for de cmd, sus paréntesis y la @", () => {
	for (const c of [
		"cmd /c 'for /d %d in (*) do rd /s /q %d'",
		"cmd /c 'for /d %%d in (*) do @rd /s /q %%d'",
		"cmd /c 'for /r C:\\ %f in (*.tmp) do (del /s /q %f)'",
		"cmd /c 'for /d %d in (*) do (echo %d & rd /s /q %~fd)'",
		"cmd /c 'for /l %i in (1,1,3) do rd /s /q build%i'",
		"cmd /c 'for /d %d in (*) do(rd /s /q %d)'",
		"cmd //c 'for /d %d in (*) do rd /s /q %d'",
		"cmd /c 'for /f \"tokens=1 delims=&\" %i in (x) do rd /s /q %i'",
	])
		assert.equal(masAlto(c), "siempre", c);
	for (const c of ["cmd /c 'for %d in (x) do rd /s /q C:\\'", "cmd /c 'FOR %d IN (x) DO rd /s /q C:\\'", "cmd /c '@rd /s /q C:\\'", "cmd /c '(rd /s /q C:\\)'", "cmd /c 'for /f \"delims=|\" %i in (x) do rd /s /q C:\\'", "cmd /c 'for /f %i in (.env) do echo %i'", "cmd /c 'for /f %i in ('\\''rd /s /q C:\\'\\'') do echo %i'", "cmd /c 'for %a in (1) do for %b in (2) do rd /s /q C:\\'"])
		assert.equal(masAlto(c), "bloqueo", c);
	assert.equal(masAlto("cmd /c 'for %d in (x) do rd /s /q build'"), "preguntar");
	for (const c of ["cmd /c 'for %d in (a b) do echo %d'", "cmd /c 'for /f %i in (lista.txt) do echo %i'"]) assert.equal(masAlto(c), undefined, c);
});

test("parallel con todas sus opciones con valor, las de valor optativo y las exactas", () => {
	for (const c of [
		"parallel --delay 1 rm -rf ::: /",
		"parallel --halt now,fail=1 rm -rf ::: /",
		"parallel --nice 10 rm -rf ::: /",
		"parallel --timeout 5 rm -rf ::: /",
		"parallel --retries 2 rm -rf ::: /",
		"parallel --memf 1G rm -rf ::: /",
		"parallel -D all rm -rf ::: /",
		"parallel -J perfil rm -rf ::: /",
		"parallel -j4 -D all rm -rf ::: /",
		"parallel -i {} rm -rf ::: /",
		"parallel --replace {} rm -rf ::: /",
		"parallel --eof x rm -rf ::: /",
		"parallel -l 2 rm -rf ::: /",
		"parallel -l rm -rf ::: /",
		"parallel -i -k rm -rf ::: /",
		"parallel --tag rm -rf ::: /",
		"parallel --group rm -rf ::: /",
		"parallel --compress rm -rf ::: /",
		"parallel --tag-string x rm -rf ::: /",
		"parallel --delay=1 rm -rf ::: /",
	])
		assert.equal(masAlto(c), "bloqueo", c);
	for (const c of ["parallel rm -rf ::: /", "parallel -j 4 rm -rf ::: /", "parallel --jobs 4 rm -rf ::: /"]) assert.equal(masAlto(c), "bloqueo", c);
	assert.equal(masAlto("parallel -j 4 echo ::: a b"), undefined);
});

test("el if de cmd, con cada forma de su condición y su else", () => {
	for (const c of [
		"cmd /c 'if exist C:\\ rd /s /q C:\\'",
		"cmd /c 'if not exist x rd /s /q C:\\'",
		"cmd /c 'IF EXIST x RD /S /Q C:\\'",
		"cmd /c 'if /i a==b rd /s /q C:\\'",
		"cmd /c 'if \"%x%\"==\"\" rd /s /q C:\\'",
		"cmd /c 'if \"%x%\" == \"b\" rd /s /q C:\\'",
		"cmd /c 'if errorlevel 1 rd /s /q C:\\'",
		"cmd /c 'if defined X rd /s /q C:\\'",
		"cmd /c 'if %x% EQU 1 rd /s /q C:\\'",
		"cmd /c 'if /i not %x% neq 1 rd /s /q C:\\'",
		"cmd /c 'if cmdextversion 2 rd /s /q C:\\'",
		"cmd /c 'if exist x (rd /s /q C:\\)'",
		"cmd /c 'if exist \"C:\\Program Files\" rd /s /q C:\\'",
		"cmd /c 'if exist x (echo hola) else (rd /s /q C:\\)'",
		"cmd /c 'if exist x (echo hola) else rd /s /q C:\\'",
		"cmd /c 'if exist x echo hola else rd /s /q C:\\'",
		"cmd /c 'if exist x if exist y rd /s /q C:\\'",
		"cmd /c '@if exist x rd /s /q C:\\'",
		"cmd /c 'if a==b(rd /s /q C:\\)'",
		"cmd /c 'if exist archivo(1).txt rd /s /q C:\\'",
		"cmd /c 'for %d in (x) do if exist %d rd /s /q C:\\'",
	])
		assert.equal(masAlto(c), "bloqueo", c);
	assert.equal(masAlto("cmd /c 'if exist build rd /s /q build'"), "preguntar");
	for (const c of ["cmd /c 'if exist x echo hola'", "cmd /c 'if \"%x%\"==\"\" echo vacio'", "cmd /c 'if exist rd echo hay'"]) assert.equal(masAlto(c), undefined, c);
});
