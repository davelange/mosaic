import { MAX_COLORS, MIN_COLORS } from '$lib/transform';

/** `['#1a2b3c', '#ffcc00']` → `'1a2b3c-ffcc00'` (share-URL segment). */
export function encodePalette(hexes: string[]): string {
	return hexes.map((hex) => hex.replace(/^#/, '').toLowerCase()).join('-');
}

export type DecodeResult =
	| { ok: true; colors: string[] }
	| { ok: false; error: string };

export function decodePalette(param: string): DecodeResult {
	const segments = param.toLowerCase().split('-');
	if (segments.length < MIN_COLORS || segments.length > MAX_COLORS) {
		return {
			ok: false,
			error: `A palette link holds ${MIN_COLORS} to ${MAX_COLORS} colors.`,
		};
	}
	if (!segments.every((segment) => /^[0-9a-f]{6}$/.test(segment))) {
		return { ok: false, error: 'This link contains an invalid color.' };
	}
	return { ok: true, colors: segments.map((segment) => `#${segment}`) };
}
