export interface Rgb {
	/** 0–255 */
	r: number;
	g: number;
	b: number;
}

export interface Oklab {
	L: number;
	a: number;
	b: number;
}

export interface Oklch {
	L: number;
	C: number;
	/** degrees, 0–360 */
	h: number;
}

export function hexToRgb(hex: string): Rgb {
	const match = /^#?([0-9a-f]{6})$/i.exec(hex);
	if (!match) throw new Error(`Invalid hex color: ${hex}`);
	const value = Number.parseInt(match[1], 16);
	return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff };
}

export function rgbToHex({ r, g, b }: Rgb): string {
	const channel = (v: number) => clamp255(v).toString(16).padStart(2, '0');
	return `#${channel(r)}${channel(g)}${channel(b)}`;
}

function clamp255(v: number): number {
	return Math.min(255, Math.max(0, Math.round(v)));
}

function clamp01(v: number): number {
	return Math.min(1, Math.max(0, v));
}

function srgbToLinear(c: number): number {
	return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(c: number): number {
	return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}

// Björn Ottosson's reference OKLab implementation, sRGB in/out.
export function rgbToOklab({ r, g, b }: Rgb): Oklab {
	const lr = srgbToLinear(r / 255);
	const lg = srgbToLinear(g / 255);
	const lb = srgbToLinear(b / 255);
	const l = Math.cbrt(
		0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb,
	);
	const m = Math.cbrt(
		0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb,
	);
	const s = Math.cbrt(
		0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb,
	);
	return {
		L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	};
}

/** OKLab → linear sRGB, unclamped — channels may fall outside [0, 1]. */
function oklabToLinearRgb({ L, a, b }: Oklab): [number, number, number] {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	];
}

export function oklabToRgb(lab: Oklab): Rgb {
	const [lr, lg, lb] = oklabToLinearRgb(lab);
	const channel = (c: number) => clamp255(linearToSrgb(clamp01(c)) * 255);
	return { r: channel(lr), g: channel(lg), b: channel(lb) };
}

/** True when the color fits in sRGB (unclamped linear channels in [0, 1]). */
export function oklabInGamut(lab: Oklab): boolean {
	const eps = 1e-6;
	return oklabToLinearRgb(lab).every((c) => c >= -eps && c <= 1 + eps);
}

export function hexToOklab(hex: string): Oklab {
	return rgbToOklab(hexToRgb(hex));
}

export function oklabToHex(lab: Oklab): string {
	return rgbToHex(oklabToRgb(lab));
}

/** Comparator ordering hex colors light to dark by OKLab lightness. */
export function byLightness(a: string, b: string): number {
	return hexToOklab(b).L - hexToOklab(a).L;
}

/** Euclidean distance in OKLab — a perceptual color difference. */
export function deltaE(x: Oklab, y: Oklab): number {
	return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b);
}

export function oklabToOklch({ L, a, b }: Oklab): Oklch {
	const C = Math.hypot(a, b);
	const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
	return { L, C, h };
}

export function oklchToOklab({ L, C, h }: Oklch): Oklab {
	const rad = (h * Math.PI) / 180;
	return { L, a: C * Math.cos(rad), b: C * Math.sin(rad) };
}

/**
 * OKLCH → hex, gamut-mapping hue-true: out-of-gamut colors are pulled
 * into sRGB by binary-searching the largest in-gamut chroma at fixed
 * L and h, rather than clamping RGB channels (which shifts hue).
 */
export function oklchToHex({ L, C, h }: Oklch): string {
	if (oklabInGamut(oklchToOklab({ L, C, h }))) {
		return oklabToHex(oklchToOklab({ L, C, h }));
	}
	let lo = 0;
	let hi = C;
	for (let i = 0; i < 20 && hi - lo > 0.0005; i++) {
		const mid = (lo + hi) / 2;
		if (oklabInGamut(oklchToOklab({ L, C: mid, h }))) lo = mid;
		else hi = mid;
	}
	return oklabToHex(oklchToOklab({ L, C: lo, h }));
}

export interface Hsl {
	/** degrees 0–360 */
	h: number;
	/** 0–1 */
	s: number;
	l: number;
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
	const rn = r / 255;
	const gn = g / 255;
	const bn = b / 255;
	const max = Math.max(rn, gn, bn);
	const min = Math.min(rn, gn, bn);
	const l = (max + min) / 2;
	const d = max - min;
	if (d === 0) return { h: 0, s: 0, l };
	const s = d / (1 - Math.abs(2 * l - 1));
	let h: number;
	if (max === rn) h = 60 * (((gn - bn) / d) % 6);
	else if (max === gn) h = 60 * ((bn - rn) / d + 2);
	else h = 60 * ((rn - gn) / d + 4);
	return { h: (h + 360) % 360, s, l };
}

// --- CSS string formatters, all taking a hex color ---

export function formatHex(hex: string): string {
	return rgbToHex(hexToRgb(hex));
}

export function formatRgb(hex: string): string {
	const { r, g, b } = hexToRgb(hex);
	return `rgb(${r}, ${g}, ${b})`;
}

export function formatHsl(hex: string): string {
	const { h, s, l } = rgbToHsl(hexToRgb(hex));
	return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

export function formatOklch(hex: string): string {
	const { L, C, h } = oklabToOklch(hexToOklab(hex));
	const lightness = (L * 100).toFixed(1);
	const chroma = C.toFixed(3);
	const hue = C < 0.001 ? '0' : h.toFixed(1);
	return `oklch(${lightness}% ${chroma} ${hue})`;
}
