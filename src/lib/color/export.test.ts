import { describe, expect, it } from 'vitest';
import { toCssVariables, toJsonArray, toTailwindTheme } from './export';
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
		const theme = toTailwindTheme(['#3b82f6', '#e11d48']);
		expect(theme.startsWith('@theme {\n')).toBe(true);
		expect(theme.endsWith('\n}')).toBe(true);

		const lines = theme.split('\n').slice(1, -1);
		expect(lines).toHaveLength(2 * RAMP_STEPS.length);
		for (const line of lines) {
			expect(line).toMatch(/^\t--color-[12]-\d+: #[0-9a-f]{6};$/);
		}
		for (const step of RAMP_STEPS) {
			expect(theme).toContain(`--color-1-${step}: `);
			expect(theme).toContain(`--color-2-${step}: `);
		}
	});
});
