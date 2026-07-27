import { hexToOklab, type Oklab, oklabToHex } from './index';

/** Tailwind-style step keys, lightest (50) to darkest (950). */
export const RAMP_STEPS = [
	50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950,
] as const;

export type RampStep = (typeof RAMP_STEPS)[number];

/**
 * OKLab lightness target for each step, index-aligned with RAMP_STEPS.
 * First rough pass — a later issue tunes these.
 */
export const STEP_LIGHTNESS = [
	0.97, 0.93, 0.86, 0.78, 0.7, 0.62, 0.54, 0.46, 0.38, 0.3, 0.24,
] as const;

/**
 * Derive an 11-step tint/shade ramp from one hex color. Deliberately naive:
 * hold the source's OKLab a/b constant, pin L to each step target, and let
 * oklabToRgb clamp out-of-gamut results.
 */
export function buildRamp(hex: string): Record<RampStep, string> {
	const { a, b } = hexToOklab(hex);
	const ramp = {} as Record<RampStep, string>;
	RAMP_STEPS.forEach((step, i) => {
		const target: Oklab = { L: STEP_LIGHTNESS[i], a, b };
		ramp[step] = oklabToHex(target);
	});
	return ramp;
}
