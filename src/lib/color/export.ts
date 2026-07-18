/** Whole-palette export strings for "Copy all". */

export function toCssVariables(hexes: string[]): string {
	const lines = hexes.map((hex, i) => `\t--paleta-${i + 1}: ${hex};`);
	return `:root {\n${lines.join('\n')}\n}`;
}

export function toJsonArray(hexes: string[]): string {
	return JSON.stringify(hexes);
}
