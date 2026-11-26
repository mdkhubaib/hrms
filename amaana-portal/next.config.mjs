import { fileURLToPath } from "node:url"

export default {
	devIndicators: false,
	agentRules: false,
	turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
};
