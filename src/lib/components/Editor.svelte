<script lang="ts">
	import { byLightness } from '$lib/color';
	import Zap from '@lucide/svelte/icons/zap';
	import Undo from '@lucide/svelte/icons/undo';
	import Redo from '@lucide/svelte/icons/redo';
	import type { EditorStore } from '$lib/editor.svelte';
	import {
		MAX_COLORS,
		MIN_COLORS,
		addColor,
		removeColor,
		reroll,
		setShade,
		toggleLock,
	} from '$lib/transform';
	import { savePalette } from '$lib/storage';
	import { newId } from '$lib/id';
	import { flip } from 'svelte/animate';
	import Families from './Families.svelte';
	import FamilyTweaks from './FamilyTweaks.svelte';
	import Swatch from './Swatch.svelte';

	// Slide tiles to their new spots when a re-roll reshuffles the light-to-dark
	// order; honour a reduced-motion preference by snapping instead.
	const flipDuration =
		typeof matchMedia !== 'undefined' &&
		matchMedia('(prefers-reduced-motion: reduce)').matches
			? 0
			: 280;

	let {
		store,
		thumbnail = null,
		imageUrl = null,
		onsaved,
	}: {
		store: EditorStore;
		thumbnail?: string | null;
		imageUrl?: string | null;
		onsaved?: () => void;
	} = $props();

	const count = $derived(store.state.colors.length);
	const hasPool = $derived(store.state.pool !== null);
	const hasFamilies = $derived(store.state.families.length > 0);

	// Display the palette light to dark, keeping each color's original index so
	// lock/remove operations still target the right entry in state.
	const sorted = $derived(
		store.state.colors
			.map((color, index) => ({ color, index }))
			.sort((a, b) => byLightness(a.color.hex, b.color.hex)),
	);

	// Which family the overview strip has open, so the mosaic can settle
	// back and let that family's swatches carry the eye. A family with no
	// swatch of its own focuses nothing — dimming the whole mosaic to
	// highlight an empty set just reads as a fault.
	let selectedFamily = $state<string | null>(null);
	let mosaicEl: HTMLElement | undefined = $state();
	const focused = $derived(
		store.state.colors.some((color) => color.family === selectedFamily)
			? selectedFamily
			: null,
	);

	// The photo is the subject right up until you reach for the palette. From
	// then on it steps back — blurred, with the family strip rising onto it —
	// and comes forward again the moment you let go. One state drives both so
	// they arrive and leave together.
	let hovering = $state(false);
	let focusing = $state(false);
	let moving = $state(false);

	let coarse = $state(false);
	$effect(() => {
		const query = matchMedia('(hover: none)');
		const sync = () => (coarse = query.matches);
		sync();
		query.addEventListener('change', sync);
		return () => query.removeEventListener('change', sync);
	});

	/**
	 * On a touch screen neither hover nor focus says anything about intent: a
	 * scroll that starts on the palette fires the same enter as reaching for
	 * it, and focus is left sitting whereever the last tap landed. So only the
	 * deliberate acts count there — a family open, a dot in hand. With a
	 * cursor, arriving is itself the statement, and focus is how a keyboard
	 * says the same thing.
	 */
	const engaged = $derived(
		coarse
			? moving || selectedFamily !== null
			: hovering || focusing || moving || selectedFamily !== null,
	);

	let saved = $state(false);
	let saveFailed = $state(false);
	let savedTimer: ReturnType<typeof setTimeout> | undefined;

	function save() {
		try {
			savePalette({
				id: newId(),
				createdAt: Date.now(),
				colors: store.hexes,
				locked: store.state.colors.map((color) => color.locked),
				pool: store.state.pool,
				thumbnail,
			});
		} catch {
			saveFailed = true;
			clearTimeout(savedTimer);
			savedTimer = setTimeout(() => {
				saveFailed = false;
			}, 2400);
			return;
		}
		onsaved?.();
		saved = true;
		saveFailed = false;
		clearTimeout(savedTimer);
		savedTimer = setTimeout(() => {
			saved = false;
		}, 1200);
	}

	function onKeydown(event: KeyboardEvent) {
		if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z')
			return;
		event.preventDefault();
		if (event.shiftKey) store.redo();
		else store.undo();
	}
</script>

<svelte:window onkeydown={onKeydown} />

<div class="wrapper">
	{#if imageUrl}
		<div class="frame">
			<img
				class="image"
				src={imageUrl}
				alt="Where these colors were pulled from"
			/>
			<!-- The blur is laid over the photo, not applied to it: filtering
			     the image itself bleeds its edges out into the page. -->
			<div class="veil" class:on={engaged} aria-hidden="true"></div>
		</div>
	{/if}

	<!-- The hover that reveals the strip has a keyboard equal in the focus
	     handlers, and the controls it wraps are one working set. -->
	<div
		class="action-bar"
		class:ballast={hasFamilies && !engaged}
		role="group"
		aria-label="Palette"
		onpointerenter={() => (hovering = true)}
		onpointerleave={() => (hovering = false)}
		onfocusin={(event) =>
			// Only a keyboard focus counts. A click leaves focus sitting on the
			// button it hit, which would otherwise pin the strip open long
			// after the pointer has gone.
			(focusing =
				(event.target as HTMLElement | null)?.matches?.(':focus-visible') ??
				false)}
		onfocusout={(event) => {
			if (!event.currentTarget.contains(event.relatedTarget as Node | null))
				focusing = false;
		}}
	>
		{#if hasFamilies}
			<Families
				{store}
				bind:selected={selectedFamily}
				order={sorted}
				mosaic={mosaicEl}
				revealed={engaged}
				bind:moving
			>
				{#snippet tweaks()}
					<FamilyTweaks {store} selected={selectedFamily} />
				{/snippet}
			</Families>
		{/if}

		<ul class="mosaic" class:focusing={focused !== null} bind:this={mosaicEl}>
			{#each sorted as { color, index }, i (index)}
				<li
					class="cell"
					class:muted={focused !== null && color.family !== focused}
					animate:flip={{ duration: flipDuration }}
				>
					<Swatch
						{color}
						index={i}
						first={i === 0}
						last={i === sorted.length - 1}
						canRemove={count > MIN_COLORS}
						ontogglelock={() => store.apply((s) => toggleLock(s, index))}
						onremove={() => store.apply((s) => removeColor(s, index))}
						onshade={(shade) => store.apply((s) => setShade(s, index, shade))}
					/>
				</li>
			{/each}
		</ul>

		<div class="controls">
			<button
				class="control primary"
				onclick={() => store.apply(reroll)}
				disabled={!hasPool}
				title={hasPool
					? 'Replace unlocked colors with new ones from the image'
					: 'Re-roll needs the source image'}
				aria-label="Re-roll unlocked colors"
			>
				<Zap size={16} aria-hidden="true" />
			</button>

			<span class="stepper" title="How many colors to pull">
				<button
					class="step"
					onclick={() =>
						store.apply((s) => removeColor(s, s.colors.length - 1))}
					disabled={count <= MIN_COLORS}
					aria-label="Fewer colors"
				>
					−
				</button>
				<span class="count">{count}</span>
				<button
					class="step"
					onclick={() => store.apply(addColor)}
					disabled={count >= MAX_COLORS || !hasPool}
					aria-label="More colors"
				>
					+
				</button>
			</span>

			<span class="history">
				<button
					class="step"
					onclick={() => store.undo()}
					disabled={!store.canUndo}
					aria-label="Undo"
					title="Undo"
				>
					<Undo size={15} aria-hidden="true" />
				</button>
				<button
					class="step"
					onclick={() => store.redo()}
					disabled={!store.canRedo}
					aria-label="Redo"
					title="Redo"
				>
					<Redo size={15} aria-hidden="true" />
				</button>
			</span>

			<button
				class="control save"
				class:failed={saveFailed}
				onclick={save}
				title="Save this palette in your browser"
			>
				{saveFailed ? "Couldn't save" : saved ? 'Saved' : 'Save'}
			</button>
		</div>
	</div>
</div>

<style>
	.wrapper {
		display: flex;
		flex-direction: column;
		align-items: center;
		height: 100%;
	}

	/* Auto margins center the content like justify-content did, but when
	   open scales make it taller than the viewport the top stays
	   reachable and the page scrolls instead of clipping. */
	.wrapper > :first-child {
		margin-top: auto;
	}

	.wrapper > :last-child {
		margin-bottom: auto;
	}

	/* The frame has to end exactly where the photo does — the veil is sized
	   to it, and any overhang would show as an unblurred sliver. */
	.frame {
		position: relative;
		display: flex;
		max-width: calc(100% + var(--space-2));
	}

	.image {
		display: block;
		max-width: 100%;
		max-height: 96vh;
		border-radius: var(--radius-sm);
	}

	/* Clipped to the photo's own box, so the blur stops dead at the edge
	   instead of feathering into the page. */
	.veil {
		position: absolute;
		inset: 0;
		border-radius: var(--radius-sm);
		pointer-events: none;
		backdrop-filter: blur(0px);
		transition: backdrop-filter 0.32s ease;
	}

	.veil.on {
		backdrop-filter: blur(10px);
	}

	@media (prefers-reduced-motion: reduce) {
		.veil {
			transition: none;
		}
	}

	.action-bar {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		max-width: 680px;
		width: 95%;
		/* Above the veil: the veil is positioned and would otherwise paint
		   over the rail that overlaps the photo, and blur it along with it. */
		position: relative;
		z-index: 1;
		/* The counterweight to the strip's collapse: while the strip is
		   hidden it gives up its room, and this holds the same room open
		   down here so the column's total height — and with it the photo's
		   position — never changes. */
		padding-bottom: 0;
		transition: padding-bottom var(--strip-timing);

		@media screen and (min-width: 40rem) {
			width: 90%;
		}
	}

	.action-bar.ballast {
		padding-bottom: var(--strip-collapse);
	}

	/* A touch screen keeps the strip out permanently, so there is never any
	   room to give back. */
	@media (hover: none) {
		.action-bar.ballast {
			padding-bottom: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.action-bar {
			transition: none;
		}
	}

	.mosaic {
		list-style: none;
		/* Clears the strip above. A phone can't spare as much for it. */
		margin: var(--space-3) 0 0;
		padding: var(--grout-gap);
		display: flex;
		gap: var(--grout-gap);
		background: var(--grout);
		border-radius: var(--radius);
		box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);

		@media screen and (max-width: 40rem) {
			margin-top: var(--space-1);
		}
	}

	.cell {
		flex: 1 1 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--grout-gap);
		transition: opacity 0.16s ease;
	}

	/* With a family open, everything outside it steps back — the tweak is
	   about to move only the swatches still lit. */
	.focusing .cell.muted {
		opacity: 0.32;
	}

	@media (prefers-reduced-motion: reduce) {
		.cell {
			transition: none;
		}
	}

	.controls {
		display: flex;
		align-items: stretch;
		gap: var(--space-2);
		/* The full set of controls is ~500px wide; let rows form on
		   narrow screens instead of overflowing the action bar. */
		flex-wrap: wrap;
	}

	/* One height for every chip in the row — icon buttons pad out
	   taller than text ones otherwise. */
	.controls .control,
	.controls .stepper,
	.controls .history {
		height: 2.125rem;
		padding-top: 0;
		padding-bottom: 0;
	}

	.failed {
		border-color: color-mix(in srgb, #e88b7d 45%, var(--grout));
		color: #e88b7d;
	}

	.primary {
		background: var(--chalk);
		color: var(--void);
		border-color: var(--chalk);
		font-weight: 700;
	}

	.primary:hover:not(:disabled) {
		background: #fff;
		border-color: #fff;
	}

	.stepper {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		border: 1px solid var(--grout);
		background: var(--raised);
		border-radius: var(--radius-sm);
		padding: 3px;
	}

	.step {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.6rem;
		height: 1.6rem;
		border: none;
		background: none;
		color: var(--chalk);
		border-radius: 4px;
		cursor: pointer;
		font-size: 1rem;
		line-height: 1;
	}

	.step:hover:not(:disabled) {
		background: var(--raised-hi);
	}

	.step:disabled {
		opacity: 0.35;
		cursor: default;
	}

	.count {
		font-family: var(--font-mono);
		font-size: 0.82rem;
		min-width: 1.1rem;
		text-align: center;
	}

	/* Undo/redo share one chip, the same grammar as the count stepper:
	   a bordered instrument holding two quiet steps. */
	.history {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		border: 1px solid var(--grout);
		background: var(--raised);
		border-radius: var(--radius-sm);
		padding: 3px;
	}

	/* Holds the right-hand end of the row, where the copy menu used to sit
	   beside it. */
	.save {
		margin-left: auto;
	}
</style>
