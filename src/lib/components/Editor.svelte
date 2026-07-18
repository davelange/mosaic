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
	import Swatch from './Swatch.svelte';

	let {
		store,
		thumbnail = null,
	}: { store: EditorStore; thumbnail?: string | null } = $props();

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
	let savedTimer: ReturnType<typeof setTimeout> | undefined;

	function save() {
		savePalette({
			id: crypto.randomUUID(),
			createdAt: Date.now(),
			colors: store.hexes,
			locked: store.state.colors.map((color) => color.locked),
			pool: store.state.pool,
			thumbnail,
		});
		saved = true;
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

<div class="palette">
	{#each store.state.colors as color, i (i)}
		<Swatch
			{color}
			canRemove={count > MIN_COLORS}
			ontogglelock={() => store.apply((s) => toggleLock(s, i))}
			onremove={() => store.apply((s) => removeColor(s, i))}
		/>
	{/each}
</div>

<div class="controls">
	<button
		onclick={() => store.apply(reroll)}
		disabled={!hasPool}
		title={hasPool
			? 'Replace unlocked colors with new ones from the image'
			: 'Re-roll needs the source image'}
	>
		🎲 Re-roll
	</button>
	<span class="stepper">
		<button
			onclick={() => store.apply((s) => removeColor(s, s.colors.length - 1))}
			disabled={count <= MIN_COLORS}
			aria-label="Fewer colors"
		>
			−
		</button>
		<span>{count}</span>
		<button
			onclick={() => store.apply(addColor)}
			disabled={count >= MAX_COLORS || !hasPool}
			aria-label="More colors"
		>
			+
		</button>
	</span>
	<button onclick={() => store.undo()} disabled={!store.canUndo}>↩ Undo</button>
	<button onclick={() => store.redo()} disabled={!store.canRedo}>↪ Redo</button>
	<details class="menu" bind:open={copyAllOpen}>
		<summary>{copiedAll ? 'Copied!' : 'Copy all'}</summary>
		<div class="options">
			<button onclick={() => copyAll(toCssVariables(store.hexes))}>CSS variables</button>
			<button onclick={() => copyAll(toJsonArray(store.hexes))}>JSON</button>
		</div>
	</details>
	<button onclick={copyLink} title="Copy a shareable link to this palette">
		{linkCopied ? 'Copied!' : '🔗 Copy link'}
	</button>
	<button onclick={save} title="Save this palette in your browser">
		{saved ? 'Saved!' : '💾 Save'}
	</button>
</div>

<style>
	.palette {
		display: flex;
		gap: var(--space-2);
		margin-top: var(--space-3);
		flex-wrap: wrap;
	}

	.controls {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-top: var(--space-3);
		flex-wrap: wrap;
	}

	.controls button {
		border: 1px solid var(--line);
		background: var(--bg);
		border-radius: var(--radius);
		cursor: pointer;
		padding: var(--space-1) var(--space-2);
	}

	.controls button:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.stepper {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: var(--space-1);
	}

	.stepper button {
		border: none;
	}

	.menu {
		position: relative;
	}

	.menu summary {
		border: 1px solid var(--line);
		background: var(--bg);
		border-radius: var(--radius);
		cursor: pointer;
		padding: var(--space-1) var(--space-2);
		list-style: none;
	}

	.options {
		position: absolute;
		z-index: 1;
		display: flex;
		flex-direction: column;
		background: var(--bg);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: var(--space-1);
		gap: var(--space-1);
		white-space: nowrap;
	}
</style>
