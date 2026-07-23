import { describe, expect, it } from 'vitest';
import { toCssVariables, toJsonArray } from './export';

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
});
