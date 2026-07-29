<script lang="ts">
	import { byLightness, hexToOklab, oklabToOklch } from '$lib/color';
	import type { ColorFamily } from '$lib/color/family';
	import type { EditorStore } from '$lib/editor.svelte';
	import { moveToFamily, type PaletteColor } from '$lib/transform';
	import { tick, type Snippet } from 'svelte';

	let {
		store,
		selected = $bindable(null),
		order,
		mosaic = null,
		revealed = false,
		moving = $bindable(false),
		tweaks,
	}: {
		store: EditorStore;
		selected?: string | null;
		/** The palette in the order the mosaic shows it, so dot n is swatch n. */
		order: { color: PaletteColor; index: number }[];
		/** The mosaic element, measured to aim the connector lines. */
		mosaic?: HTMLElement | null;
		/** Whether the strip is showing. It waits offstage until the palette
		    is actually being worked on. */
		revealed?: boolean;
		/** True while a dot is in hand. Reported back so the caller can hold
		    the strip open for the length of the drag. */
		moving?: boolean;
		/** Controls for the open family. They belong to the strip, so the
		    strip places them — stacked directly on top of the rail they act
		    on, and out of the flow so opening a family moves nothing. */
		tweaks?: Snippet;
	} = $props();

	/**
	 * Whether the pointer is a finger. Not a screen-size question: a dot is
	 * dragged, and a fingertip covers far more of one than a cursor does.
	 */
	let coarse = $state(false);
	$effect(() => {
		const query = matchMedia('(hover: none)');
		const sync = () => (coarse = query.matches);
		sync();
		query.addEventListener('change', sync);
		return () => query.removeEventListener('change', sync);
	});

	const DOT = $derived(coarse ? 18 : 13);
	/**
	 * A stand-in drop for the connector lines, used only until the lane has
	 * been measured. How tall the lane actually is belongs to the stylesheet,
	 * which shortens it on a narrow screen.
	 */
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

	/**
	 * The strip reads light to dark, the same direction as the mosaic below,
	 * so the wires run roughly parallel instead of crossing. Weight is already
	 * carried by segment width; ordering by it too would say the same thing
	 * twice. State keeps its own weight-first order — family index there keys
	 * the default-palette pick and the -2 name suffixes.
	 */
	const shown = $derived(
		[...families].sort((a, b) => byLightness(a.hex, b.hex)),
	);

	interface Dot {
		/** Position in the mosaic, so the connector knows which swatch. */
		slot: number;
		/** Position in palette state, which is what a move addresses. */
		index: number;
		color: PaletteColor;
		/** Position in the strip — what the segment geometry is indexed by. */
		family: number;
	}

	const dots: Dot[] = $derived(
		order.map((entry, slot) => ({
			slot,
			index: entry.index,
			color: entry.color,
			family: shown.findIndex((f) => f.name === entry.color.family),
		})),
	);

	let sectionEl: HTMLElement | undefined = $state();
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
			// Whatever the real distance is — a floor here would push the
			// lines past the mosaic wherever the lane is shorter than it.
			wireDrop = Math.max(0, mosaic.getBoundingClientRect().top - top - 1);
		}
	}

	$effect(() => {
		// Re-measure when the cast changes, not only when the box resizes.
		// Depend on `selected` rather than on the wires it produces: the
		// wires are computed from what measure() writes, and reading them
		// here would drive the effect in a circle.
		// `shown`, not `families`: a tweak that reorders the strip moves the
		// segments without changing how many there are.
		shown;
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

	/**
	 * Which families would take the dot in hand, worked out the moment it is
	 * picked up rather than as each one is passed over. A family the palette
	 * has already drained has nothing to hand back, and finding that out only
	 * by dropping on it — and watching the dot spring home — is no answer at
	 * all. Doesn't depend on the pointer, so it survives the drag without
	 * being recomputed per frame.
	 */
	const takers = $derived.by(() => {
		if (dragging === null) return null;
		const { index } = dots[dragging];
		return shown.map(
			(family) => moveToFamily(store.state, index, family.name) !== store.state,
		);
	});

	/** Whether letting go here would actually take. */
	const dropOk = $derived(
		takers !== null && over !== null && over >= 0 && takers[over] === true,
	);

	function grab(event: PointerEvent, dot: Dot) {
		if (dot.color.locked) return;
		event.preventDefault();
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		dragging = dot.slot;
		dragX = dotX(dot);
		over = dot.family;
		// Pointer capture retargets the boundary events the caller watches to
		// decide it's being used, so say so outright instead.
		moving = true;
	}

	function drag(event: PointerEvent) {
		if (dragging === null || !barEl) return;
		const origin = barEl.getBoundingClientRect();
		dragX = Math.max(0, Math.min(origin.width, event.clientX - origin.left));
		over = segRects.findIndex(
			(rect) => dragX >= rect.left && dragX <= rect.left + rect.width,
		);
	}

	/**
	 * Hand focus to the family a slot just landed in. The dot itself is gone
	 * from where it was, so leaving focus behind would strand it; the segment
	 * both says where the color went and names it out loud.
	 */
	async function focusFamily(position: number) {
		await tick();
		segEls[position]?.focus();
	}

	function drop() {
		const slot = dragging;
		const target = over;
		dragging = null;
		over = null;
		moving = false;
		if (slot === null || target === null || target < 0) return;
		const dot = dots[slot];
		const family = shown[target];
		if (!family || family.name === dot.color.family) return;
		const before = store.state;
		store.apply((s) => moveToFamily(s, dot.index, family.name));
		// A family with nothing spare refuses the drop; only follow a move
		// that actually took.
		if (store.state !== before) focusFamily(target);
	}

	/**
	 * Keyboard equivalent: walk to the nearest family that will take it —
	 * along the strip as drawn, so left and right mean what they look like.
	 */
	function step(dot: Dot, direction: -1 | 1) {
		for (
			let i = dot.family + direction;
			i >= 0 && i < shown.length;
			i += direction
		) {
			const next = moveToFamily(store.state, dot.index, shown[i].name);
			if (next !== store.state) {
				store.apply(() => next);
				focusFamily(i);
				return;
			}
		}
	}

	const wires = $derived(
		selected === null
			? []
			: dots
					.filter((dot) => dot.color.family === selected)
					.map((dot) => ({ x1: dotX(dot), x2: swatchXs[dot.slot] }))
					.filter((wire) => Number.isFinite(wire.x2)),
	);

	/**
	 * The last lines drawn, kept after the family closes. The lane takes a
	 * moment to shut; without this the lines would blink out on the first
	 * frame of it and leave an empty gap collapsing on its own.
	 */
	let drawn = $state<{ x1: number; x2: number }[]>([]);
	$effect(() => {
		if (wires.length > 0) drawn = wires;
	});

	function share(family: ColorFamily): number {
		return Math.round((family.weight / total) * 100);
	}

	function held(family: ColorFamily): number {
		return dots.filter((dot) => dot.color.family === family.name).length;
	}

	/**
	 * How much of the palette a family holds. A plain count, not "n of m
	 * candidates" — a family can be given more slots than the image gave it
	 * distinct colors, and the extras are shades derived from it, so a
	 * denominator taken from the pool would read as a ceiling that isn't one.
	 */
	function tally(family: ColorFamily): string {
		const count = held(family);
		if (count === 0) return 'none in the palette';
		return `${count} swatch${count === 1 ? '' : 'es'} in the palette`;
	}

	/** Dark ink on a light family, so the label stays legible either way. */
	function lightFamily(family: ColorFamily): boolean {
		return oklabToOklch(hexToOklab(family.hex)).L > 0.62;
	}

	/**
	 * Closing an open family by hitting its segment a second time is a fair
	 * ask of a mouse, but not of a thumb: on a touch screen the strip is
	 * always out and the panel covers much of the photo, so the way out
	 * wants to be larger than the chip that opened it. Anywhere off the
	 * strip will do. Pointers that can hover keep the toggle, where a stray
	 * click on a swatch shouldn't throw the family away.
	 */
	function dismiss(event: PointerEvent) {
		if (selected === null || !coarse) return;
		if (sectionEl?.contains(event.target as Node)) return;
		selected = null;
	}
</script>

<!-- Dot size is the script's, since it also does the placement maths; handed
     to the stylesheet so the two can't drift apart. -->
<svelte:window onpointerdown={dismiss} />

<section
	class="families"
	class:revealed
	bind:this={sectionEl}
	style:--dot={`${DOT}px`}
	aria-label="Colors in this image"
>
	<!-- Rail and dots rise together, so the strip arrives as one object. -->
	<div class="strip">
		{#if tweaks}
			<div class="tweaks">{@render tweaks()}</div>
		{/if}

		<div class="bar" bind:this={barEl}>
			{#each shown as family, i (family.name)}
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
					class:full={takers !== null && i !== origin && !takers[i]}
					style:background={family.hex}
					style:flex-grow={family.weight}
					onclick={() =>
						(selected = selected === family.name ? null : family.name)}
					aria-pressed={selected === family.name}
					title={`${family.name} — ${share(family)}% of the image, ${tally(family)}`}
				>
					<span class="label">
						<span class="name">{family.name}</span>
						<span class="share">{share(family)}%</span>
					</span>
				</button>
			{/each}
		</div>

		<!-- One dot per palette color, hanging under the family it came from and
	     pointing at the mosaic below: the balance is legible without counting
	     swatches, and a wire leaves the dot it belongs to. -->
		<div class="dots">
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
	</div>

	<!-- The lines come and go; the lane they run in does not. -->
	<svg
		class="wires"
		class:open={wires.length > 0}
		class:quiet={dragging !== null}
		bind:this={wireEl}
		height={WIRES}
		aria-hidden="true"
	>
		{#each drawn as wire, i (i)}
			<path
				d={`M ${wire.x1} 0 C ${wire.x1} ${wireDrop * 0.7}, ${wire.x2} ${wireDrop * 0.3}, ${wire.x2} ${wireDrop}`}
			/>
		{/each}
	</svg>
</section>

<style>
	.families {
		/* The rail's own height, so the mount below is exact rather than a
		   guess in viewport units. */
		--seg: 2.75rem;
		--rail: calc(var(--seg) + 2 * var(--grout-gap));
		/* The drop the connector lines have to make. Shortened on a narrow
		   screen, where the lines have far less ground to cover sideways and
		   the room is better spent on the palette. */
		--lane: 26px;

		/* Showing: the rail, the dots beneath it, and the lane the connector
		   lines run down. The lane is held open whether lines are in it or
		   not, so opening a family never moves the mosaic. */
		--open: calc(var(--rail) + var(--space-1) + var(--dot) + var(--lane));
		/* Hidden: the strip keeps its place and overflows; only the space it
		   claims goes away. The editor gives that space back below the
		   palette, so the photo above doesn't shift. */
		--closed: calc(var(--open) - var(--strip-collapse));

		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		/* Clamped on the image's bottom edge — half the rail over the photo,
		   half off it. The families stay tied to the picture they came from
		   without covering it, and the dots hang clear onto the page. */
		margin-top: calc(var(--rail) / -2);
		height: var(--closed);
		transition: height var(--strip-timing);
	}

	/* Reaching for the palette slides the mosaic down and brings the strip in
	   to fill the room it made. */
	.families.revealed {
		height: var(--open);
	}

	@media screen and (max-width: 40rem) {
		.families {
			--lane: 6px;
		}
	}

	/*
	 * The strip holds its position whether it's showing or not — it is the
	 * mosaic that moves out of its way. It lifts a little as it fades, so it
	 * reads as rising onto the photo rather than switching on. `flex: none`
	 * keeps it at full size while the section around it is collapsed.
	 */
	.strip {
		position: relative;
		display: flex;
		flex: none;
		flex-direction: column;
		gap: var(--space-1);
		opacity: 0;
		translate: 0 10px;
		pointer-events: none;
		transition:
			opacity 0.2s ease,
			translate 0.26s cubic-bezier(0.2, 0.8, 0.3, 1);
	}

	.revealed .strip {
		opacity: 1;
		translate: 0 0;
		pointer-events: auto;
	}

	/* Nothing to hover with on a touch screen: waiting for a reveal that can
	   never come would put the families out of reach entirely, so the strip
	   just stays out. */
	@media (hover: none) {
		.families {
			height: var(--open);
		}

		.strip {
			opacity: 1;
			translate: 0 0;
			pointer-events: auto;
		}
	}

	/* Sits on the rail, growing up over the photo. Out of flow, so opening a
	   family neither moves the rail off the photo's edge nor shifts the
	   mosaic. */
	.tweaks {
		position: absolute;
		left: 0;
		right: 0;
		bottom: calc(100% + var(--space-2));
	}

	.dots {
		position: relative;
		height: var(--dot);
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
		/* Lifted off the photo it sits on, the same way the mosaic is. */
		box-shadow: 0 10px 26px rgba(0, 0, 0, 0.34);
	}

	.segment {
		position: relative;
		flex: 1 1 0;
		/* Even a two-percent family stays wide enough to hit. */
		min-width: var(--seg);
		height: var(--seg);
		padding: 0;
		border: none;
		cursor: pointer;
		overflow: hidden;
		transition:
			box-shadow 0.14s ease,
			opacity 0.14s ease;
	}

	/* Only the ends of the rail are rounded — the segments between are butted
	   up against each other, the same as the swatches below. */
	.segment:first-child {
		border-radius: var(--radius-sm) 0 0 var(--radius-sm);
	}

	.segment:last-child {
		border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
	}

	/* A lone family is both ends at once, and the rule above would square off
	   the left side it just rounded. */
	.segment:first-child:last-child {
		border-radius: var(--radius-sm);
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

	/*
	 * Said for the whole drag, not only once the dot is over it: a family
	 * that can't take this slot steps back so the ones that can stand out,
	 * and the dot is never carried somewhere it was always going to bounce
	 * off. Fading rather than hatching — the hatch already means "no swatch
	 * of this family in the palette", which is nearly the opposite.
	 */
	.segment.full {
		opacity: 0.42;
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
		flex: none;
		width: 100%;
		overflow: visible;
		/* Decorative, and while the section is collapsed they hang over the
		   mosaic — they must never take a click meant for a swatch. */
		pointer-events: none;
		/* Close the flex gap so each line leaves its dot rather than
		   starting somewhere below it. */
		margin-top: calc(-1 * var(--space-1));
		height: var(--lane);
		opacity: 0;
		transition: opacity 0.2s ease;
	}

	/* Held back while a dot is in hand: the lines would be pointing at where
	   the dot used to be. */
	.wires.open:not(.quiet) {
		opacity: 1;
	}

	.wires path {
		fill: none;
		stroke: var(--safelight);
		stroke-width: 1.25;
		opacity: 0.75;
	}

	@media (prefers-reduced-motion: reduce) {
		.dot,
		.segment,
		.strip,
		.wires,
		.families {
			transition: none;
		}

		.strip {
			translate: 0 0;
		}
	}
</style>
