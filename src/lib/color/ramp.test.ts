import { describe, expect, it } from 'vitest';
import { hexToOklab } from './index';
import { buildRamp, RAMP_STEPS, STEP_LIGHTNESS } from './ramp';

// Shape and monotonicity only — the exact hex output depends on lightness
// constants that a later issue tunes.
describe('buildRamp', () => {
	const sources = ['#3b82f6', '#e11d48', '#22c55e', '#808080', '#f5d90a'];

	it('exposes the 50–950 step scale with matching lightness targets', () => {
		expect(RAMP_STEPS).toEqual([
			50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950,
		]);
		expect(STEP_LIGHTNESS).toHaveLength(RAMP_STEPS.length);
	});

	it('returns one valid 6-digit hex per step', () => {
		for (const source of sources) {
			const ramp = buildRamp(source);
			expect(
				Object.keys(ramp)
					.map(Number)
					.sort((a, b) => a - b),
			).toEqual([...RAMP_STEPS]);
			for (const step of RAMP_STEPS) {
				expect(ramp[step]).toMatch(/^#[0-9a-f]{6}$/);
			}
		}
	});

	it('has strictly decreasing OKLab lightness from 50 to 950', () => {
		for (const source of sources) {
			const ramp = buildRamp(source);
			const lightness = RAMP_STEPS.map((step) => hexToOklab(ramp[step]).L);
			for (let i = 1; i < lightness.length; i++) {
				expect(lightness[i]).toBeLessThan(lightness[i - 1]);
			}
		}
	});
});
