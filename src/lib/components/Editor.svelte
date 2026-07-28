<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import { byLightness } from '$lib/color';
	import {
		toCssVariables,
		toCssVariablesWithScales,
		toJsonArray,
		toTailwindConfig,
		toTailwindTheme,
	} from '$lib/color/export';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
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
	import { slide } from 'svelte/transition';
	import Families from './Families.svelte';
	import FamilyTweaks from './FamilyTweaks.svelte';
	import Ramp from './Ramp.svelte';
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

	// Display the palette light to dark, keeping each color's original index so
	// lock/remove operations still target the right entry in state.
	const sorted = $derived(
		store.state.colors
			.map((color, index) => ({ color, index }))
			.sort((a, b) => byLightness(a.color.hex, b.color.hex)),
	);

	// UI-only: showing scales never touches palette state or history.
	let showScales = $state(false);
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

	let copyAllOpen = $state(false);
	let copyAllEl: HTMLDetailsElement | undefined = $state();
	let copiedAll = $state(false);
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;

	async function copyAll(value: string) {
		copyAllOpen = false;
		copiedAll = await copyText(value);
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => {
			copiedAll = false;
		}, 1200);
	}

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
		// Native <details> has no Escape behavior; close the copy-all menu
		// and hand focus back to its summary so keyboard users aren't lost.
		if (event.key === 'Escape' && copyAllOpen) {
			copyAllOpen = false;
			copyAllEl?.querySelector('summary')?.focus();
			return;
		}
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
		<img
			class="image"
			src={imageUrl}
			alt="Where these colors were pulled from"
		/>
	{/if}

	<div class="action-bar">
		{#if store.state.families.length > 0}
			<Families
				{store}
				bind:selected={selectedFamily}
				order={sorted}
				mosaic={mosaicEl}
			/>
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
						flatBottom={showScales}
						canRemove={count > MIN_COLORS}
						ontogglelock={() => store.apply((s) => toggleLock(s, index))}
						onremove={() => store.apply((s) => removeColor(s, index))}
						onshade={(shade) => store.apply((s) => setShade(s, index, shade))}
					/>
					{#if showScales}
						<div transition:slide={{ duration: flipDuration }}>
							<Ramp
								hex={color.hex}
								first={i === 0}
								last={i === sorted.length - 1}
							/>
						</div>
					{/if}
				</li>
			{/each}
		</ul>

		<button
			class="seam"
			onclick={() => (showScales = !showScales)}
			aria-expanded={showScales}
			title={showScales
				? 'Hide the tint and shade scales'
				: 'Show a tint and shade scale for each color'}
		>
			<span class="chev" class:open={showScales} aria-hidden="true">
				<ChevronDown size={13} />
			</span>
			Scales
		</button>

		<FamilyTweaks {store} selected={selectedFamily} />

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

			<span class="output">
				<details
					class="copy-all"
					bind:this={copyAllEl}
					bind:open={copyAllOpen}
					onfocusout={(event) => {
						if (
							!event.currentTarget.contains(event.relatedTarget as Node | null)
						)
							copyAllOpen = false;
					}}
				>
					<summary class="control" title="Copy the whole palette">
						{copiedAll ? 'Copied' : 'Copy all'}
					</summary>
					<div class="options" role="group" aria-label="Copy the palette as">
						<button onclick={() => copyAll(toCssVariables(store.hexes))}>
							CSS variables
						</button>
						<button
							onclick={() => copyAll(toCssVariablesWithScales(store.hexes))}
						>
							CSS variables + scales
						</button>
						<button onclick={() => copyAll(toJsonArray(store.hexes))}>
							JSON
						</button>
						<button onclick={() => copyAll(toTailwindTheme(store.hexes))}>
							Tailwind v4
						</button>
						<button onclick={() => copyAll(toTailwindConfig(store.hexes))}>
							Tailwind v3 config
						</button>
					</div>
				</details>

				<button
					class="control"
					class:failed={saveFailed}
					onclick={save}
					title="Save this palette in your browser"
				>
					{saveFailed ? "Couldn't save" : saved ? 'Saved' : 'Save'}
				</button>
			</span>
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

	.image {
		max-width: calc(100% + var(--space-2));
		max-height: 96vh;
		border-radius: var(--radius-sm);
	}

	.action-bar {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		max-width: 680px;
		width: 95%;
		translate: 0 -4vh;

		@media screen and (min-width: 40rem) {
			width: 90%;
		}
	}

	.mosaic {
		list-style: none;
		margin: var(--space-3) 0 0;
		padding: var(--grout-gap);
		display: flex;
		gap: var(--grout-gap);
		background: var(--grout);
		border-radius: var(--radius);
		box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);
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

	/* The mosaic's foot: a slim tab on the seam it opens, captioned in
	   the lab's monospace voice. */
	.seam {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		margin-top: calc(var(--grout-gap) - var(--space-2));
		padding: 3px 0 4px;
		border: 1px solid var(--grout);
		background: var(--surface);
		color: var(--fog);
		border-radius: 0 0 var(--radius) var(--radius);
		font-family: var(--font-mono);
		font-size: 0.62rem;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		cursor: pointer;
		transition:
			color 0.14s ease,
			background 0.14s ease;
	}

	.seam:hover {
		color: var(--mist);
		background: var(--raised);
	}

	.chev {
		display: inline-flex;
		transition: transform 0.2s ease;
	}

	.chev.open {
		transform: rotate(180deg);
	}

	@media (prefers-reduced-motion: reduce) {
		.chev {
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

	.output {
		display: flex;
		align-items: stretch;
		gap: var(--space-2);
		margin-left: auto;
	}

	.copy-all {
		position: relative;
		display: flex;
	}

	.copy-all summary {
		flex: 1;
		list-style: none;
		white-space: nowrap;
	}

	.copy-all summary::-webkit-details-marker {
		display: none;
	}

	.options {
		position: absolute;
		left: 0;
		top: 100%;
		z-index: 2;
		margin-top: 4px;
		display: flex;
		flex-direction: column;
		background: var(--surface);
		border: 1px solid var(--grout);
		border-radius: var(--radius-sm);
		padding: 4px;
		gap: 2px;
		box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
	}

	.options button {
		font-family: var(--font-mono);
		font-size: 0.76rem;
		text-align: left;
		white-space: nowrap;
		border: none;
		background: none;
		color: var(--chalk);
		padding: var(--space-1) var(--space-2);
		border-radius: 4px;
		cursor: pointer;
	}

	.options button:hover {
		background: var(--raised-hi);
	}
</style>
