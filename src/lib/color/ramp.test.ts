import { describe, expect, it } from 'vitest';
import { hexToOklab, oklabToOklch } from './index';
import { buildRamp, RAMP_STEPS, STEP_CHROMA, STEP_LIGHTNESS } from './ramp';

// Structure, monotonicity, and anchoring only — the exact hex output
// depends on tuned constants that may shift without breaking behavior.
describe('buildRamp', () => {
	const sources = ['#3b82f6', '#e11d48', '#22c55e', '#808080', '#f5d90a'];

	/** Index of the step whose lightness target is nearest the source's L. */
	function anchorIndex(source: string): number {
		const { L } = hexToOklab(source);
		let best = 0;
		for (let i = 1; i < STEP_LIGHTNESS.length; i++) {
			if (
				Math.abs(STEP_LIGHTNESS[i] - L) < Math.abs(STEP_LIGHTNESS[best] - L)
			) {
				best = i;
			}
		}
		return best;
	}

	it('exposes the 50–950 step scale with matching per-step constants', () => {
		expect(RAMP_STEPS).toEqual([
			50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950,
		]);
		expect(STEP_LIGHTNESS).toHaveLength(RAMP_STEPS.length);
		expect(STEP_CHROMA).toHaveLength(RAMP_STEPS.length);
		for (let i = 1; i < STEP_LIGHTNESS.length; i++) {
			expect(STEP_LIGHTNESS[i]).toBeLessThan(STEP_LIGHTNESS[i - 1]);
		}
		for (const multiplier of STEP_CHROMA) {
			expect(multiplier).toBeGreaterThan(0);
			expect(multiplier).toBeLessThanOrEqual(1);
		}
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

	it('anchors the exact source hex at its nearest-lightness step, once', () => {
		for (const source of sources) {
			const ramp = buildRamp(source);
			const expectedStep = RAMP_STEPS[anchorIndex(source)];
			expect(ramp[expectedStep]).toBe(source);
			const occurrences = RAMP_STEPS.filter(
				(step) => ramp[step] === source,
			).length;
			expect(occurrences).toBe(1);
		}
	});

	it('has strictly decreasing lightness on generated (non-anchor) steps', () => {
		for (const source of sources) {
			const ramp = buildRamp(source);
			const anchor = anchorIndex(source);
			const generated = RAMP_STEPS.filter((_, i) => i !== anchor).map(
				(step) => hexToOklab(ramp[step]).L,
			);
			for (let i = 1; i < generated.length; i++) {
				expect(generated[i]).toBeLessThan(generated[i - 1]);
			}
		}
	});

	it('keeps the anchored step within its neighbors lightness window', () => {
		const eps = 0.005;
		for (const source of sources) {
			const ramp = buildRamp(source);
			const anchor = anchorIndex(source);
			const anchorL = hexToOklab(ramp[RAMP_STEPS[anchor]]).L;
			if (anchor > 0) {
				const above = hexToOklab(ramp[RAMP_STEPS[anchor - 1]]).L;
				expect(anchorL).toBeLessThan(above + eps);
			}
			if (anchor < RAMP_STEPS.length - 1) {
				const below = hexToOklab(ramp[RAMP_STEPS[anchor + 1]]).L;
				expect(anchorL).toBeGreaterThan(below - eps);
			}
		}
	});

	it('produces an achromatic ramp from gray input', () => {
		const ramp = buildRamp('#808080');
		for (const step of RAMP_STEPS) {
			const { C } = oklabToOklch(hexToOklab(ramp[step]));
			expect(C).toBeLessThan(0.01);
		}
	});

	it('holds hue near the source across chromatic steps', () => {
		for (const source of ['#3b82f6', '#e11d48']) {
			const sourceHue = oklabToOklch(hexToOklab(source)).h;
			const ramp = buildRamp(source);
			for (const step of RAMP_STEPS) {
				const { C, h } = oklabToOklch(hexToOklab(ramp[step]));
				if (C < 0.05) continue; // hue is noisy near the achromatic axis
				const diff = Math.abs(((h - sourceHue + 540) % 360) - 180);
				expect(diff).toBeLessThan(8);
			}
		}
	});

	it('yields 11 distinct steps for near-white and near-black sources', () => {
		for (const source of ['#fdfdfd', '#040404', '#ffffff', '#000000']) {
			const ramp = buildRamp(source);
			const unique = new Set(RAMP_STEPS.map((step) => ramp[step]));
			expect(unique.size).toBe(RAMP_STEPS.length);
		}
	});
});
