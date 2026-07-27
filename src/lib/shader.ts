import { MAX_COLORS } from '$lib/transform';

/**
 * The animated gradient behind the editor: one soft blob per palette color
 * drifting on a slow Lissajous orbit, blended and sunk into the page's
 * graphite. Rendering is plain WebGL1 on a fullscreen triangle.
 */
export interface GradientBackground {
	/** Retarget the palette; the field crossfades instead of snapping. */
	setColors(hexes: string[]): void;
	stop(): void;
}

type Vec3 = [number, number, number];

const VERT = `
	attribute vec2 a_pos;
	void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const FRAG = `
	precision mediump float;

	uniform vec2 u_res;
	uniform float u_time;
	uniform vec3 u_colors[${MAX_COLORS}];
	uniform int u_count;

	// Each color anchors a blob drifting on its own Lissajous orbit; the
	// differing frequencies keep the field from ever visibly repeating.
	vec2 blobPos(int i, float t) {
		float fi = float(i);
		return vec2(
			0.5 + 0.44 * sin(t * (0.041 + 0.013 * fi) + fi * 2.4),
			0.5 + 0.44 * cos(t * (0.036 + 0.011 * fi) + fi * 1.7)
		);
	}

	float hash(vec2 p) {
		return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
	}

	void main() {
		vec2 uv = gl_FragCoord.xy / u_res;
		float aspect = u_res.x / u_res.y;
		vec2 p = vec2(uv.x * aspect, uv.y);

		// Inverse-square falloff blend, accumulated in squared space so the
		// mids between two colors stay luminous instead of going muddy.
		vec3 acc = vec3(0.0);
		float wsum = 0.0;
		for (int i = 0; i < ${MAX_COLORS}; i++) {
			if (i >= u_count) break;
			vec2 b = blobPos(i, u_time);
			vec2 d = p - vec2(b.x * aspect, b.y);
			float w = 1.0 / (dot(d, d) + 0.08);
			acc += u_colors[i] * u_colors[i] * w;
			wsum += w;
		}
		vec3 col = sqrt(acc / max(wsum, 0.0001));

		// Sink the gradient into the page's graphite so chrome stays legible,
		// and breathe a touch more color into the center than the edges.
		// The wash is normalized to a fixed perceived brightness: warm hues
		// (yellows, ambers) carry far more luminance than blues, so a fixed
		// mix ratio either makes them shout or, dimmed toward the blue-gray
		// graphite, muddies them into brown. Re-saturate, equalize the
		// luminance, and lay the result over the graphite as colored light.
		vec3 voidCol = vec3(0.051, 0.055, 0.067);
		float vign = smoothstep(1.05, 0.25, distance(uv, vec2(0.5)));
		float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
		vec3 rich = clamp(mix(vec3(luma), col, 1.45), 0.0, 1.0);
		float targetL = 0.030 + 0.095 * vign;
		col = voidCol + rich * (targetL / max(luma, 0.05));

		// Dither hides the banding a low-res smooth gradient would show.
		col += (hash(gl_FragCoord.xy) - 0.5) / 128.0;

		gl_FragColor = vec4(col, 1.0);
	}
`;

function hexToRgb(hex: string): Vec3 {
	const n = parseInt(hex.replace('#', ''), 16);
	return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * Start rendering into `canvas`. Returns null when WebGL is unavailable or
 * the shader fails to build — callers just keep the flat page background.
 */
export function startGradientBackground(
	canvas: HTMLCanvasElement,
): GradientBackground | null {
	const gl = canvas.getContext('webgl', {
		antialias: false,
		depth: false,
		stencil: false,
	});
	if (!gl) return null;
	// Non-null alias — narrowing doesn't reach the closures below.
	const ctx = gl;

	function compile(type: number, src: string) {
		const shader = ctx.createShader(type);
		if (!shader) return null;
		ctx.shaderSource(shader, src);
		ctx.compileShader(shader);
		if (!ctx.getShaderParameter(shader, ctx.COMPILE_STATUS)) return null;
		return shader;
	}

	const vs = compile(ctx.VERTEX_SHADER, VERT);
	const fs = compile(ctx.FRAGMENT_SHADER, FRAG);
	const program = ctx.createProgram();
	if (!vs || !fs || !program) return null;
	ctx.attachShader(program, vs);
	ctx.attachShader(program, fs);
	ctx.linkProgram(program);
	if (!ctx.getProgramParameter(program, ctx.LINK_STATUS)) return null;
	ctx.useProgram(program);

	const buf = ctx.createBuffer();
	ctx.bindBuffer(ctx.ARRAY_BUFFER, buf);
	ctx.bufferData(
		ctx.ARRAY_BUFFER,
		new Float32Array([-1, -1, 3, -1, -1, 3]),
		ctx.STATIC_DRAW,
	);
	const aPos = ctx.getAttribLocation(program, 'a_pos');
	ctx.enableVertexAttribArray(aPos);
	ctx.vertexAttribPointer(aPos, 2, ctx.FLOAT, false, 0, 0);

	const uRes = ctx.getUniformLocation(program, 'u_res');
	const uTime = ctx.getUniformLocation(program, 'u_time');
	const uColors = ctx.getUniformLocation(program, 'u_colors');
	const uCount = ctx.getUniformLocation(program, 'u_count');

	const media = matchMedia('(prefers-reduced-motion: reduce)');

	// Uniform color slots the shader reads. `current` eases toward `target`
	// every frame so palette edits (reroll, add, remove) crossfade instead of
	// snapping.
	const current: Vec3[] = [];
	const target: Vec3[] = [];
	let targetCount = 0;

	function setColors(hexes: string[]) {
		const next = hexes.slice(0, MAX_COLORS).map(hexToRgb);
		// A slot that just came into existence starts from the average of what's
		// on screen, so it fades in from the ambient tone instead of popping.
		const avg: Vec3 = current.length
			? (current
					.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0])
					.map((v) => v / current.length) as Vec3)
			: [0.05, 0.055, 0.065];
		for (let i = 0; i < next.length; i++) {
			target[i] = next[i];
			if (!current[i]) current[i] = [...avg];
		}
		target.length = next.length;
		targetCount = next.length;
	}

	// The gradient is smooth by nature — render at reduced resolution and
	// let CSS scale it up; dithering keeps banding away.
	function resize() {
		const scale = 0.5 * Math.min(devicePixelRatio || 1, 2);
		canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
		canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
		ctx.viewport(0, 0, canvas.width, canvas.height);
	}
	resize();
	window.addEventListener('resize', resize);

	const colorData = new Float32Array(MAX_COLORS * 3);
	let raf = 0;
	let last = performance.now();

	function frame(now: number) {
		raf = requestAnimationFrame(frame);
		const dt = Math.min((now - last) / 1000, 0.1);
		last = now;

		// Exponential ease toward the target palette.
		const k = 1 - Math.exp(-dt * 2.5);
		for (let i = 0; i < targetCount; i++) {
			const c = current[i];
			const t = target[i];
			for (let ch = 0; ch < 3; ch++) c[ch] += (t[ch] - c[ch]) * k;
		}
		current.length = targetCount;

		for (let i = 0; i < targetCount; i++) colorData.set(current[i], i * 3);
		ctx.uniform3fv(uColors, colorData);
		ctx.uniform1i(uCount, targetCount);
		ctx.uniform2f(uRes, canvas.width, canvas.height);
		// Reduced motion: hold the field still, but keep drawing so color
		// crossfades still settle.
		ctx.uniform1f(uTime, media.matches ? 40.0 : now / 1000);
		ctx.drawArrays(ctx.TRIANGLES, 0, 3);
	}
	raf = requestAnimationFrame(frame);

	return {
		setColors,
		stop() {
			cancelAnimationFrame(raf);
			window.removeEventListener('resize', resize);
			ctx.getExtension('WEBGL_lose_context')?.loseContext();
		},
	};
}
