/** Whole-palette export strings for "Copy all". */

import { buildRamp, RAMP_STEPS } from './ramp';

export function toCssVariables(hexes: string[]): string {
	const lines = hexes.map((hex, i) => `\t--mosaic-${i + 1}: ${hex};`);
	return `:root {\n${lines.join('\n')}\n}`;
}

export function toJsonArray(hexes: string[]): string {
	return JSON.stringify(hexes);
}

// Numeric slug for now — a later issue swaps in real color names here.
function tailwindSlug(index: number, step: number): string {
	return `--color-${index + 1}-${step}`;
}

export function toTailwindTheme(hexes: string[]): string {
	const lines = hexes.flatMap((hex, i) => {
		const ramp = buildRamp(hex);
		return RAMP_STEPS.map(
			(step) => `\t${tailwindSlug(i, step)}: ${ramp[step]};`,
		);
	});
	return `@theme {\n${lines.join('\n')}\n}`;
}
