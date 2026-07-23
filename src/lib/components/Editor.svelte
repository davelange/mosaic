<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import { encodePalette } from '$lib/codec';
	import { toCssVariables, toJsonArray } from '$lib/color/export';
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
	import Swatch from './Swatch.svelte';

	let {
		store,
		thumbnail = null,
		onsaved,
	}: {
		store: EditorStore;
		thumbnail?: string | null;
		onsaved?: () => void;
	} = $props();

	const count = $derived(store.state.colors.length);
	const hasPool = $derived(store.state.pool !== null);

	let copyAllOpen = $state(false);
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
		if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return;
		event.preventDefault();
		if (event.shiftKey) store.redo();
		else store.undo();
	}
</script>

<svelte:window onkeydown={onKeydown} />

<ul class="mosaic">
	{#each store.state.colors as color, i (i)}
		<Swatch
			{color}
			index={i}
			canRemove={count > MIN_COLORS}
			ontogglelock={() => store.apply((s) => toggleLock(s, i))}
			onremove={() => store.apply((s) => removeColor(s, i))}
		/>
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
	>
		Re-roll
	</button>

	<span class="stepper" title="How many colors to pull">
		<button
			class="step"
			onclick={() => store.apply((s) => removeColor(s, s.colors.length - 1))}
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
		<button class="control" onclick={() => store.undo()} disabled={!store.canUndo}>
			Undo
		</button>
		<button class="control" onclick={() => store.redo()} disabled={!store.canRedo}>
			Redo
		</button>
	</span>

	<span class="spacer"></span>

	<details class="menu" bind:open={copyAllOpen}>
		<summary class="control">{copiedAll ? 'Copied' : 'Copy all'}</summary>
		<div class="options">
			<button onclick={() => copyAll(toCssVariables(store.hexes))}>CSS variables</button>
			<button onclick={() => copyAll(toJsonArray(store.hexes))}>JSON</button>
		</div>
	</details>
	<button class="control" onclick={copyLink} title="Copy a shareable link to this palette">
		{linkCopied ? 'Copied' : 'Copy link'}
	</button>
	<button
		class="control"
		class:failed={saveFailed}
		onclick={save}
		title="Save this palette in your browser"
	>
		{saveFailed ? "Couldn't save" : saved ? 'Saved' : 'Save'}
	</button>
</div>

<style>
	/* The mosaic band — tesserae set in grout. The container's grout colour
	   shows through the gaps between tiles. */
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

	.controls {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-top: var(--space-3);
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

	.spacer {
		flex: 1;
	}

	.menu {
		position: relative;
	}

	.menu summary {
		list-style: none;
	}

	.menu summary::-webkit-details-marker {
		display: none;
	}

	.options {
		position: absolute;
		z-index: 2;
		margin-top: 4px;
		display: flex;
		flex-direction: column;
		background: var(--surface);
		border: 1px solid var(--grout);
		border-radius: var(--radius-sm);
		padding: 4px;
		gap: 2px;
		white-space: nowrap;
		box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
	}

	.options button {
		font-family: var(--font-mono);
		font-size: 0.76rem;
		text-align: left;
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

	@media (max-width: 30rem) {
		.spacer {
			display: none;
		}
	}
</style>
