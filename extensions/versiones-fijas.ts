import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function versionesFijas(_pi: ExtensionAPI): void {
	process.env.PI_SKIP_VERSION_CHECK = "1";
}
