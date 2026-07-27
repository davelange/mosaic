/** Whole-palette export strings for "Copy all". */

import { namePalette } from './name';
import { buildRamp, RAMP_STEPS } from './ramp';

export function toCssVariables(hexes: string[]): string {
	const lines = hexes.map((hex, i) => `\t--mosaic-${i + 1}: ${hex};`);
	return `:root {\n${lines.join('\n')}\n}`;
}

/** CSS custom properties with a full 50–950 scale per named color. */
export function toCssVariablesWithScales(hexes: string[]): string {
	const slugs = namePalette(hexes);
	const lines = hexes.flatMap((hex, i) => {
		const ramp = buildRamp(hex);
		return RAMP_STEPS.map(
			(step) => `\t--paleta-${slugs[i]}-${step}: ${ramp[step]};`,
		);
	});
	return `:root {\n${lines.join('\n')}\n}`;
}

export function toJsonArray(hexes: string[]): string {
	return JSON.stringify(hexes);
}

export function toTailwindTheme(hexes: string[]): string {
	const slugs = namePalette(hexes);
	const lines = hexes.flatMap((hex, i) => {
		const ramp = buildRamp(hex);
		return RAMP_STEPS.map(
			(step) => `\t--color-${slugs[i]}-${step}: ${ramp[step]};`,
		);
	});
	return `@theme {\n${lines.join('\n')}\n}`;
}

/** Quote an object key only when it isn't a valid bare JS identifier. */
function jsKey(key: string): string {
	return /^[A-Za-z_$][\w$]*$/.test(key) ? key : `'${key}'`;
}

/** Tailwind v3 `theme.extend.colors` config snippet. */
export function toTailwindConfig(hexes: string[]): string {
	const slugs = namePalette(hexes);
	const colors = hexes
		.map((hex, i) => {
			const ramp = buildRamp(hex);
			const steps = RAMP_STEPS.map(
				(step) => `\t\t\t\t${step}: '${ramp[step]}',`,
			);
			return `\t\t\t${jsKey(slugs[i])}: {\n${steps.join('\n')}\n\t\t\t},`;
		})
		.join('\n');
	return `theme: {\n\textend: {\n\t\tcolors: {\n${colors}\n\t\t},\n\t},\n},`;
}
