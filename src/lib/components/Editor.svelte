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
	import { encodePalette } from '$lib/codec';
	import Dices from '@lucide/svelte/icons/dices';
	import Undo from '@lucide/svelte/icons/undo';
	import Redo from '@lucide/svelte/icons/redo';
	import type { EditorStore } from '$lib/editor.svelte';
	import {
		MAX_COLORS,
		MIN_COLORS,
		addColor,
		removeColor,
		reroll,
		toggleLock,
	} from '$lib/transform';
	import { savePalette } from '$lib/storage';
	import { newId } from '$lib/id';
	import { flip } from 'svelte/animate';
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

	let linkCopied = $state(false);
	let linkTimer: ReturnType<typeof setTimeout> | undefined;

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

	async function copyLink() {
		const url = `${location.origin}/p/${encodePalette(store.hexes)}`;
		linkCopied = await copyText(url);
		clearTimeout(linkTimer);
		linkTimer = setTimeout(() => {
			linkCopied = false;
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
		<ul class="mosaic">
			{#each sorted as { color, index }, i (index)}
				<li class="cell" animate:flip={{ duration: flipDuration }}>
					<Swatch
						{color}
						index={i}
						first={i === 0}
						last={i === sorted.length - 1}
						canRemove={count > MIN_COLORS}
						ontogglelock={() => store.apply((s) => toggleLock(s, index))}
						onremove={() => store.apply((s) => removeColor(s, index))}
					/>
				</li>
			{/each}
		</ul>

		{#if showScales}
			<ul class="scales">
				{#each sorted as { color, index } (index)}
					<li class="scale" animate:flip={{ duration: flipDuration }}>
						<Ramp hex={color.hex} />
					</li>
				{/each}
			</ul>
		{/if}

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
				<Dices size={16} aria-hidden="true" />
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
					class="control"
					onclick={() => store.undo()}
					disabled={!store.canUndo}
					aria-label="Undo"
					title="Undo"
				>
					<Undo size={16} aria-hidden="true" />
				</button>
				<button
					class="control"
					onclick={() => store.redo()}
					disabled={!store.canRedo}
					aria-label="Redo"
					title="Redo"
				>
					<Redo size={16} aria-hidden="true" />
				</button>
			</span>

			<button
				class="control"
				class:pressed={showScales}
				onclick={() => (showScales = !showScales)}
				aria-pressed={showScales}
				title={showScales
					? 'Hide the tint and shade scales'
					: 'Show a tint and shade scale for each color'}
			>
				Scales
			</button>

			<details
				class="copy-all"
				bind:this={copyAllEl}
				bind:open={copyAllOpen}
				onfocusout={(event) => {
					if (!event.currentTarget.contains(event.relatedTarget as Node | null))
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
				class="control save-btn"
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
		justify-content: center;
		align-items: center;
		height: 100%;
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
	}

	.scales {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--grout-gap);
	}

	.pressed {
		background: var(--raised-hi);
		border-color: var(--grout-hi);
	}

	.controls {
		display: flex;
		align-items: stretch;
		gap: var(--space-2);
		/* The full set of controls is ~500px wide; let rows form on
		   narrow screens instead of overflowing the action bar. */
		flex-wrap: wrap;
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

	.history {
		display: inline-flex;
		gap: var(--space-2);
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

	.save-btn {
		margin-left: auto;
	}
</style>
