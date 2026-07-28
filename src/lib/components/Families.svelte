<script lang="ts">
	import { hexToOklab, oklabToOklch } from '$lib/color';
	import type { ColorFamily } from '$lib/color/family';
	import type { EditorStore } from '$lib/editor.svelte';
	import { moveToFamily, type PaletteColor } from '$lib/transform';

	let {
		store,
		selected = $bindable(null),
		order,
		mosaic = null,
	}: {
		store: EditorStore;
		selected?: string | null;
		/** The palette in the order the mosaic shows it, so dot n is swatch n. */
		order: { color: PaletteColor; index: number }[];
		/** The mosaic element, measured to aim the connector lines. */
		mosaic?: HTMLElement | null;
	} = $props();

	const DOT = 13;
	/** Height of the lane the connector lines run down. */
	const WIRES = 26;

	// Every family the image holds, not only the ones a swatch landed on —
	// the point of the strip is to show what was there to choose from.
	const families = $derived(store.state.families);
	const inPalette = $derived(
		new Set(store.state.colors.map((color) => color.family)),
	);
	const total = $derived(
		families.reduce((sum, family) => sum + family.weight, 0) || 1,
	);

	interface Dot {
		/** Position in the mosaic, so the connector knows which swatch. */
		slot: number;
		/** Position in palette state, which is what a move addresses. */
		index: number;
		color: PaletteColor;
		family: number;
	}

	const dots: Dot[] = $derived(
		order.map((entry, slot) => ({
			slot,
			index: entry.index,
			color: entry.color,
			family: families.findIndex((f) => f.name === entry.color.family),
		})),
	);

	let barEl: HTMLDivElement | undefined = $state();
	let wireEl: SVGSVGElement | undefined = $state();
	let segEls: HTMLElement[] = $state([]);
	let segRects = $state<{ left: number; width: number }[]>([]);
	let swatchXs = $state<number[]>([]);
	/**
	 * How far the lines actually have to fall. The flex gaps either side of
	 * the lane are not in its own box, so a line drawn to the lane's height
	 * stops short of the mosaic; the SVG overflows instead.
	 */
	let wireDrop = $state(WIRES);

	/**
	 * Segment widths come out of flex, not straight from the weights (a
	 * two-percent family is held open by a minimum width), and the mosaic is
	 * laid out by a different component. Measure both rather than model them.
	 */
	function measure() {
		if (!barEl) return;
		const origin = barEl.getBoundingClientRect();
		segRects = segEls.filter(Boolean).map((el) => {
			const rect = el.getBoundingClientRect();
			return { left: rect.left - origin.left, width: rect.width };
		});
		swatchXs = mosaic
			? [...mosaic.children].map((el) => {
					const rect = el.getBoundingClientRect();
					return rect.left - origin.left + rect.width / 2;
				})
			: [];
		if (mosaic && wireEl) {
			const top = wireEl.getBoundingClientRect().top;
			wireDrop = Math.max(WIRES, mosaic.getBoundingClientRect().top - top - 1);
		}
	}

	$effect(() => {
		// Re-measure when the cast changes, not only when the box resizes.
		// Depend on `selected` rather than on the wires it produces: the
		// wires are computed from what measure() writes, and reading them
		// here would drive the effect in a circle.
		families.length;
		order.length;
		selected;
		measure();
		const observer = new ResizeObserver(measure);
		if (barEl) observer.observe(barEl);
		if (mosaic) observer.observe(mosaic);
		return () => observer.disconnect();
	});

	/** Dots of one family fan out around the middle of its segment. */
	function dotX(dot: Dot): number {
		const rect = segRects[dot.family];
		if (!rect) return 0;
		const siblings = dots.filter((d) => d.family === dot.family);
		const rank = siblings.findIndex((d) => d.slot === dot.slot);
		const spread = Math.min(
			Math.max(rect.width - DOT - 4, 0),
			(siblings.length - 1) * (DOT + 5),
		);
		const start = rect.left + rect.width / 2 - spread / 2;
		return siblings.length > 1
			? start + (rank * spread) / (siblings.length - 1)
			: start;
	}

	let dragging = $state<number | null>(null);
	let dragX = $state(0);
	let over = $state<number | null>(null);

	/** The family the dragged dot started in — going back there is not a
	    refusal, just a cancel. */
	const origin = $derived(dragging === null ? null : dots[dragging].family);

	/** Whether letting go here would actually take. */
	const dropOk = $derived(
		dragging !== null &&
			over !== null &&
			over >= 0 &&
			families[over] !== undefined &&
			moveToFamily(store.state, dots[dragging].index, families[over].name) !==
				store.state,
	);

	function grab(event: PointerEvent, dot: Dot) {
		if (dot.color.locked) return;
		event.preventDefault();
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		dragging = dot.slot;
		dragX = dotX(dot);
		over = dot.family;
	}

	function drag(event: PointerEvent) {
		if (dragging === null || !barEl) return;
		const origin = barEl.getBoundingClientRect();
		dragX = Math.max(0, Math.min(origin.width, event.clientX - origin.left));
		over = segRects.findIndex(
			(rect) => dragX >= rect.left && dragX <= rect.left + rect.width,
		);
	}

	function drop() {
		const slot = dragging;
		const target = over;
		dragging = null;
		over = null;
		if (slot === null || target === null || target < 0) return;
		const dot = dots[slot];
		const family = families[target];
		if (!family || family.name === dot.color.family) return;
		store.apply((s) => moveToFamily(s, dot.index, family.name));
	}

	/** Keyboard equivalent: walk to the nearest family that will take it. */
	function step(dot: Dot, direction: -1 | 1) {
		for (
			let i = dot.family + direction;
			i >= 0 && i < families.length;
			i += direction
		) {
			const next = moveToFamily(store.state, dot.index, families[i].name);
			if (next !== store.state) {
				store.apply(() => next);
				return;
			}
		}
	}

	const wires = $derived(
		selected === null || dragging !== null
			? []
			: dots
					.filter((dot) => dot.color.family === selected)
					.map((dot) => ({ x1: dotX(dot), x2: swatchXs[dot.slot] }))
					.filter((wire) => Number.isFinite(wire.x2)),
	);

	function share(family: ColorFamily): number {
		return Math.round((family.weight / total) * 100);
	}

	function held(family: ColorFamily): number {
		return dots.filter((dot) => dot.color.family === family.name).length;
	}

	/** Dark ink on a light family, so the label stays legible either way. */
	function lightFamily(family: ColorFamily): boolean {
		return oklabToOklch(hexToOklab(family.hex)).L > 0.62;
	}
</script>

<section class="families" aria-label="Colors in this image">
	<!-- One dot per palette color, sitting over the family it came from:
	     the balance is legible without counting swatches. -->
	<div class="dots" style:height={`${DOT}px`}>
		{#each dots as dot (dot.index)}
			<button
				class="dot"
				class:locked={dot.color.locked}
				class:lifted={dragging === dot.slot}
				class:lit={selected !== null && dot.color.family === selected}
				style:left={`${(dragging === dot.slot ? dragX : dotX(dot)) - DOT / 2}px`}
				style:background={dot.color.hex}
				style:width={`${DOT}px`}
				style:height={`${DOT}px`}
				onpointerdown={(event) => grab(event, dot)}
				onpointermove={drag}
				onpointerup={drop}
				onpointercancel={drop}
				onkeydown={(event) => {
					if (dot.color.locked) return;
					if (event.key === 'ArrowLeft') {
						event.preventDefault();
						step(dot, -1);
					} else if (event.key === 'ArrowRight') {
						event.preventDefault();
						step(dot, 1);
					}
				}}
				title={dot.color.locked
					? `${dot.color.hex} is locked to ${dot.color.family}`
					: `${dot.color.hex} — drag to move this slot to another family`}
				aria-label={`${dot.color.hex}, from ${dot.color.family ?? 'no family'}. Arrow keys move it to another family.`}
			></button>
		{/each}
	</div>

	<div class="bar" bind:this={barEl}>
		{#each families as family, i (family.name)}
			<button
				bind:this={segEls[i]}
				class="segment"
				class:selected={selected === family.name}
				class:darkInk={lightFamily(family)}
				class:absent={!inPalette.has(family.name)}
				class:target={dragging !== null && over === i && dropOk}
				class:refusing={dragging !== null &&
					over === i &&
					over !== origin &&
					!dropOk}
				style:background={family.hex}
				style:flex-grow={family.weight}
				onclick={() =>
					(selected = selected === family.name ? null : family.name)}
				aria-pressed={selected === family.name}
				title={`${family.name} — ${share(family)}% of the image, ${held(family)} of ${family.members.length} in the palette`}
			>
				<span class="label">
					<span class="name">{family.name}</span>
					<span class="share">{share(family)}%</span>
				</span>
			</button>
		{/each}
	</div>

	<!-- The lane only opens when a family is selected, so the strip sits
	     tight against the mosaic the rest of the time. -->
	<svg
		class="wires"
		bind:this={wireEl}
		height={wires.length > 0 ? WIRES : 0}
		aria-hidden="true"
	>
		{#each wires as wire, i (i)}
			<path
				d={`M ${wire.x1} 0 C ${wire.x1} ${wireDrop * 0.7}, ${wire.x2} ${wireDrop * 0.3}, ${wire.x2} ${wireDrop}`}
			/>
		{/each}
	</svg>
</section>

<style>
	.families {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.dots {
		position: relative;
	}

	.dot {
		position: absolute;
		top: 0;
		padding: 0;
		border: 1px solid var(--void);
		border-radius: 50%;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
		cursor: grab;
		touch-action: none;
		transition:
			left 0.16s ease,
			transform 0.12s ease;
	}

	.dot.lit {
		border-color: var(--safelight);
	}

	.dot.locked {
		cursor: default;
		border-style: dashed;
		border-color: var(--mist);
	}

	/* No transition on the dragged dot — it has to track the pointer. */
	.dot.lifted {
		transition: none;
		cursor: grabbing;
		transform: scale(1.25);
		z-index: 2;
	}

	/* A strip of the image's colors at the size they actually occupy it,
	   laid out like the mosaic below so the two read as one instrument. */
	.bar {
		display: flex;
		gap: var(--grout-gap);
		padding: var(--grout-gap);
		background: var(--grout);
		border-radius: var(--radius);
	}

	.segment {
		position: relative;
		flex: 1 1 0;
		/* Even a two-percent family stays wide enough to hit. */
		min-width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border: none;
		border-radius: var(--radius-sm);
		cursor: pointer;
		overflow: hidden;
		transition: box-shadow 0.14s ease;
	}

	.segment:first-child {
		border-radius: var(--radius-sm) 0 0 var(--radius-sm);
	}

	.segment:last-child {
		border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
	}

	/* A family with no swatch in the palette is still part of the image;
	   hatch it rather than hide it. */
	.absent::after {
		content: '';
		position: absolute;
		inset: 0;
		background: repeating-linear-gradient(
			45deg,
			rgba(13, 14, 17, 0.22) 0 3px,
			transparent 3px 8px
		);
	}

	.segment.selected {
		box-shadow: inset 0 0 0 2px var(--safelight);
	}

	.segment.target {
		box-shadow: inset 0 0 0 3px var(--chalk);
	}

	/* Full — nothing left for another slot to take. */
	.segment.refusing {
		box-shadow: inset 0 0 0 3px rgba(232, 139, 125, 0.8);
	}

	.label {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1px;
		font-family: var(--font-mono);
		font-size: 0.58rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--chalk);
		text-shadow: 0 1px 2px rgba(13, 14, 17, 0.55);
		/* Narrow segments clip their own label instead of spilling it over
		   the neighbours. */
		overflow: hidden;
		white-space: nowrap;
	}

	.darkInk .label {
		color: var(--void);
		text-shadow: none;
	}

	.share {
		opacity: 0.72;
		font-size: 0.54rem;
	}

	.wires {
		display: block;
		width: 100%;
		overflow: visible;
	}

	.wires path {
		fill: none;
		stroke: var(--safelight);
		stroke-width: 1.25;
		opacity: 0.75;
	}

	@media (prefers-reduced-motion: reduce) {
		.dot,
		.segment {
			transition: none;
		}
	}
</style>
