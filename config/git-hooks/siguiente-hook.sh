hook_siguiente() {
	esta="$(cd "$aqui" && pwd -P)"
	for alcance in --local --global --system; do
		carpeta="$(git config "$alcance" --get core.hooksPath 2>/dev/null)"
		[ -n "$carpeta" ] || continue
		case "$carpeta" in "~/"*) carpeta="$HOME/${carpeta#\~/}" ;; esac
		if [ "$(cd "$carpeta" 2>/dev/null && pwd -P)" = "$esta" ]; then break; fi
		printf '%s\n' "$carpeta/$1"
		return 0
	done
	printf '%s\n' "$(git rev-parse --git-common-dir)/hooks/$1"
}
