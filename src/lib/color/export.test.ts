import { describe, expect, it } from 'vitest';
import {
	toCssVariables,
	toCssVariablesWithScales,
	toJsonArray,
	toTailwindConfig,
	toTailwindTheme,
} from './export';
import { namePalette } from './name';
import { RAMP_STEPS } from './ramp';

describe('palette export', () => {
	it('builds CSS custom properties', () => {
		expect(toCssVariables(['#ff0000', '#00ff00'])).toBe(
			':root {\n\t--mosaic-1: #ff0000;\n\t--mosaic-2: #00ff00;\n}',
		);
	});

	it('builds a JSON array', () => {
		expect(toJsonArray(['#ff0000', '#00ff00'])).toBe('["#ff0000","#00ff00"]');
		expect(JSON.parse(toJsonArray(['#123456']))).toEqual(['#123456']);
	});

	it('builds a Tailwind v4 @theme block with a full ramp per color', () => {
		const hexes = ['#3b82f6', '#e11d48'];
		const theme = toTailwindTheme(hexes);
		expect(theme.startsWith('@theme {\n')).toBe(true);
		expect(theme.endsWith('\n}')).toBe(true);

		const lines = theme.split('\n').slice(1, -1);
		expect(lines).toHaveLength(2 * RAMP_STEPS.length);
		for (const line of lines) {
			expect(line).toMatch(/^\t--color-[a-z]+(-\d+)?-\d+: #[0-9a-f]{6};$/);
		}
		for (const slug of namePalette(hexes)) {
			for (const step of RAMP_STEPS) {
				expect(theme).toContain(`--color-${slug}-${step}: `);
			}
		}
	});

	it('uses named slugs in the v4 theme, unique per palette', () => {
		const theme = toTailwindTheme(['#14b8a6']);
		expect(theme).toContain('--color-teal-500: ');

		// Two blues dedupe as blue / blue-2.
		const twoBlues = toTailwindTheme(['#3b82f6', '#2563eb']);
		expect(twoBlues).toContain('--color-blue-50: ');
		expect(twoBlues).toContain('--color-blue-2-50: ');
	});

	it('builds CSS custom properties with full scales', () => {
		const hexes = ['#3b82f6', '#e11d48'];
		const css = toCssVariablesWithScales(hexes);
		expect(css.startsWith(':root {\n')).toBe(true);
		expect(css.endsWith('\n}')).toBe(true);

		const lines = css.split('\n').slice(1, -1);
		expect(lines).toHaveLength(2 * RAMP_STEPS.length);
		for (const line of lines) {
			expect(line).toMatch(/^\t--paleta-[a-z]+(-\d+)?-\d+: #[0-9a-f]{6};$/);
		}
		for (const slug of namePalette(hexes)) {
			for (const step of RAMP_STEPS) {
				expect(css).toContain(`--paleta-${slug}-${step}: `);
			}
		}
	});

	it('keeps the plain CSS variables export separate from the scales one', () => {
		const plain = toCssVariables(['#14b8a6']);
		expect(plain.split('\n')).toHaveLength(3);
		expect(plain).toContain('--mosaic-1: #14b8a6;');
	});

	it('builds a valid Tailwind v3 theme.extend.colors snippet', () => {
		const hexes = ['#3b82f6', '#e11d48'];
		const snippet = toTailwindConfig(hexes);

		// Evaluates as a JS object literal fragment.
		const parsed = new Function(`return {${snippet}};`)() as {
			theme: { extend: { colors: Record<string, Record<string, string>> } };
		};
		const colors = parsed.theme.extend.colors;
		const slugs = namePalette(hexes);
		expect(Object.keys(colors)).toEqual(slugs);
		for (const slug of slugs) {
			expect(Object.keys(colors[slug])).toEqual(
				RAMP_STEPS.map((step) => String(step)),
			);
			for (const value of Object.values(colors[slug])) {
				expect(value).toMatch(/^#[0-9a-f]{6}$/);
			}
		}
	});

	it('quotes suffixed color names so the v3 snippet stays valid JS', () => {
		const snippet = toTailwindConfig(['#3b82f6', '#2563eb']);
		const parsed = new Function(`return {${snippet}};`)() as {
			theme: { extend: { colors: Record<string, unknown> } };
		};
		expect(Object.keys(parsed.theme.extend.colors)).toEqual(['blue', 'blue-2']);
	});
});
