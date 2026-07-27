import {
	hexToOklab,
	hexToRgb,
	oklabToOklch,
	oklchToHex,
	rgbToHex,
} from './index';

/** Tailwind-style step keys, lightest (50) to darkest (950). */
export const RAMP_STEPS = [
	50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950,
] as const;

export type RampStep = (typeof RAMP_STEPS)[number];

/**
 * OKLCH lightness target for each step, index-aligned with RAMP_STEPS.
 * Tuned against Tailwind v4's reference palettes, smoothed for monotonic
 * spacing across the scale.
 */
export const STEP_LIGHTNESS = [
	0.985, 0.935, 0.885, 0.81, 0.71, 0.64, 0.58, 0.51, 0.45, 0.4, 0.26,
] as const;

/**
 * Chroma multiplier for each step, index-aligned with RAMP_STEPS. The
 * source chroma peaks mid-scale and tapers toward the extremes so light
 * steps stay soft (no neon 100s) and dark steps stay rich (no muddy 900s).
 */
export const STEP_CHROMA = [
	0.25, 0.45, 0.65, 0.85, 0.97, 1, 1, 0.97, 0.9, 0.82, 0.75,
] as const;

/**
 * Derive an 11-step tint/shade ramp from one hex color.
 *
 * Works in OKLCH with the source hue held constant: each step pins
 * lightness to its target, scales the source chroma by a per-step taper,
 * and converts through gamut-aware {@link oklchToHex} (no channel
 * clamping). The step whose lightness target is nearest the source's L
 * is snapped to the exact source hex, so the extracted color is always
 * literally in the scale. If gamut mapping collapses two steps to the
 * same hex, the later step's lightness is nudged darker until all 11
 * steps are distinct.
 */
export function buildRamp(hex: string): Record<RampStep, string> {
	const source = rgbToHex(hexToRgb(hex));
	const { L, C, h } = oklabToOklch(hexToOklab(source));

	// Anchor snap: the single nearest-lightness step gets the source hex.
	let anchor = 0;
	for (let i = 1; i < STEP_LIGHTNESS.length; i++) {
		if (
			Math.abs(STEP_LIGHTNESS[i] - L) < Math.abs(STEP_LIGHTNESS[anchor] - L)
		) {
			anchor = i;
		}
	}

	const hexes = new Array<string>(RAMP_STEPS.length);
	hexes[anchor] = source;
	const seen = new Set<string>([source]);

	for (let i = 0; i < RAMP_STEPS.length; i++) {
		if (i === anchor) continue;
		const chroma = C * STEP_CHROMA[i];
		let stepL = STEP_LIGHTNESS[i];
		let stepHex = oklchToHex({ L: stepL, C: chroma, h });
		// Duplicate collapse (very dark/light sources): nudge darker until
		// distinct, preserving the light-to-dark ordering of the scale.
		for (let tries = 0; seen.has(stepHex) && tries < 50; tries++) {
			stepL -= 0.004;
			stepHex = oklchToHex({ L: stepL, C: chroma, h });
		}
		hexes[i] = stepHex;
		seen.add(stepHex);
	}

	const ramp = {} as Record<RampStep, string>;
	RAMP_STEPS.forEach((step, i) => {
		ramp[step] = hexes[i];
	});
	return ramp;
}
