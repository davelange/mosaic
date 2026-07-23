<script lang="ts">
	import Editor from '$lib/components/Editor.svelte';
	import UploadSurface from '$lib/components/UploadSurface.svelte';
	import { chrome } from '$lib/chrome.svelte';
	import { EditorStore } from '$lib/editor.svelte';
	import { extractFromImage } from '$lib/extract';
	import { pickDefaultPalette } from '$lib/extract/rank';
	import { loadPalettes } from '$lib/storage';
	import { createPalette, DEFAULT_COLORS, type PaletteState } from '$lib/transform';
	import { replaceState } from '$app/navigation';
	import { onDestroy, onMount } from 'svelte';

	interface Session {
		store: EditorStore;
		previewUrl: string | null;
		thumbnail: string | null;
	}

	let session = $state<Session | null>(null);
	let busy = $state(false);
	let error = $state('');
	let confirmOpen = $state(false);
	let dialogEl = $state<HTMLDialogElement>();
	// Invalidates an in-flight extraction if the user closes mid-develop.
	let token = 0;

	// The palette state that's currently persisted. Any newer state means
	// there's unsaved work worth confirming before we throw it away.
	let savedRef = $state<PaletteState | null>(null);
	const dirty = $derived(session !== null && session.store.state !== savedRef);

	function markSaved() {
		savedRef = session?.store.state ?? null;
	}

	// Selecting a photo enters editor view: chrome steps back so the image and
	// its colors hold the screen.
	$effect(() => {
		chrome.editorMode = busy || session !== null;
	});
	onDestroy(() => {
		chrome.editorMode = false;
	});

	$effect(() => {
		if (!dialogEl) return;
		if (confirmOpen && !dialogEl.open) dialogEl.showModal();
		else if (!confirmOpen && dialogEl.open) dialogEl.close();
	});

	onMount(() => {
		const id = new URL(location.href).searchParams.get('open');
		if (!id) return;
		const savedPalette = loadPalettes().find((p) => p.id === id);
		if (!savedPalette) {
			error = 'That saved palette was not found in this browser.';
			return;
		}
		const state: PaletteState = {
			colors: savedPalette.colors.map((hex, i) => ({
				hex,
				locked: savedPalette.locked[i] ?? false,
			})),
			pool: savedPalette.pool,
			cursor: 0,
		};
		session = {
			store: new EditorStore(state),
			previewUrl: null,
			thumbnail: savedPalette.thumbnail,
		};
		// Opened straight from a saved palette — clean until it's edited.
		savedRef = session.store.state;
	});

	async function handleImage(blob: Blob) {
		const myToken = ++token;
		busy = true;
		error = '';
		try {
			const result = await extractFromImage(blob);
			if (myToken !== token) {
				// Closed while extracting — drop the stale result.
				URL.revokeObjectURL(result.previewUrl);
				return;
			}
			const defaults = pickDefaultPalette(result.pool, DEFAULT_COLORS);
			if (session?.previewUrl) URL.revokeObjectURL(session.previewUrl);
			session = {
				store: new EditorStore(createPalette(defaults, result.pool)),
				previewUrl: result.previewUrl,
				thumbnail: result.thumbnail,
			};
			// A fresh extraction is unsaved work from the start.
			savedRef = null;
		} catch (err) {
			if (myToken !== token) return;
			session = null;
			error = err instanceof Error ? err.message : 'Could not read that image.';
		} finally {
			if (myToken === token) busy = false;
		}
	}

	function requestClose() {
		// Only unsaved changes are worth a prompt; otherwise just close.
		if (dirty) confirmOpen = true;
		else closeEditor();
	}

	function closeEditor() {
		token++;
		confirmOpen = false;
		if (session?.previewUrl) URL.revokeObjectURL(session.previewUrl);
		session = null;
		savedRef = null;
		busy = false;
		error = '';
		if (location.search) replaceState('/', {});
	}
</script>

{#if busy || session}
	<button class="close" onclick={requestClose} aria-label="Close editor and start over">
		✕
	</button>
{/if}

{#if !session && !busy}
	<section class="hero">
		<p class="eyebrow">Color extraction</p>
		<h1>Develop a palette<br />from any photo.</h1>
		<p class="lede">
			Drop in a photo and Mosaic pulls five true, perceptually-distinct
			colors from it. Lock the ones you love, re-roll the rest, then copy,
			save, or share.
		</p>
	</section>

	<UploadSurface
		onimage={handleImage}
		onreject={(message) => {
			error = message;
		}}
	/>
{/if}

{#if busy}
	<p class="status" role="status">
		<span class="dot"></span>Developing colors…
	</p>
{:else if error}
	<p class="error" role="alert">{error}</p>
{/if}

{#if session}
	{#if session.previewUrl}
		<figure class="source">
			<figcaption class="eyebrow">Source</figcaption>
			<img src={session.previewUrl} alt="Where these colors were pulled from" />
		</figure>
	{/if}
	<Editor store={session.store} thumbnail={session.thumbnail} onsaved={markSaved} />
{/if}

<dialog bind:this={dialogEl} class="confirm" onclose={() => (confirmOpen = false)}>
	<p class="eyebrow">Leave editor</p>
	<h2>Discard this palette?</h2>
	<p class="dmsg">
		This palette isn't saved yet. Close now and you'll lose it — save it first
		if you want to keep it.
	</p>
	<div class="dactions">
		<button class="control" onclick={() => (confirmOpen = false)}>Keep editing</button>
		<button class="control danger" onclick={closeEditor}>Discard &amp; close</button>
	</div>
</dialog>

<style>
	.hero {
		margin: var(--space-4) 0 var(--space-4);
	}

	.hero h1 {
		font-family: var(--font-display);
		font-weight: 700;
		font-size: clamp(2.1rem, 7vw, 3.4rem);
		line-height: 1.02;
		letter-spacing: -0.03em;
		margin: var(--space-2) 0 var(--space-3);
	}

	.lede {
		max-width: 34rem;
		margin: 0;
		color: var(--mist);
		font-size: 1.02rem;
		line-height: 1.55;
	}

	.source {
		margin: var(--space-4) 0 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.source img {
		max-width: 100%;
		max-height: 15rem;
		width: fit-content;
		border-radius: var(--radius-sm);
		border: 1px solid var(--grout);
	}

	.status {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-top: var(--space-3);
		font-family: var(--font-mono);
		font-size: 0.85rem;
		color: var(--mist);
	}

	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--safelight);
		animation: pulse 1.1s ease-in-out infinite;
	}

	@keyframes pulse {
		0%,
		100% {
			opacity: 0.3;
		}
		50% {
			opacity: 1;
		}
	}

	.error {
		margin-top: var(--space-3);
		font-family: var(--font-mono);
		font-size: 0.85rem;
		color: #e88b7d;
	}

	.close {
		position: fixed;
		top: var(--space-3);
		right: var(--space-3);
		z-index: 20;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		font-size: 1rem;
		border: 1px solid var(--grout);
		background: color-mix(in srgb, var(--surface) 80%, transparent);
		color: var(--chalk);
		border-radius: var(--radius-sm);
		cursor: pointer;
		backdrop-filter: blur(6px);
		transition:
			background 0.14s ease,
			border-color 0.14s ease;
	}

	.close:hover {
		background: var(--raised-hi);
		border-color: var(--grout-hi);
	}

	.confirm {
		margin: auto;
		max-width: 25rem;
		width: calc(100% - 2rem);
		border: 1px solid var(--grout);
		background: var(--surface);
		color: var(--chalk);
		border-radius: var(--radius);
		padding: var(--space-4);
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
	}

	.confirm::backdrop {
		background: rgba(8, 9, 11, 0.72);
		backdrop-filter: blur(2px);
	}

	.confirm h2 {
		font-family: var(--font-display);
		font-weight: 700;
		font-size: 1.4rem;
		letter-spacing: -0.02em;
		margin: var(--space-2) 0;
	}

	.dmsg {
		margin: 0 0 var(--space-4);
		color: var(--mist);
		font-size: 0.95rem;
		line-height: 1.5;
	}

	.dactions {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
	}

	.danger {
		border-color: color-mix(in srgb, #e88b7d 45%, var(--grout));
		color: #e88b7d;
	}

	.danger:hover:not(:disabled) {
		background: color-mix(in srgb, #e88b7d 14%, var(--raised));
		border-color: #e88b7d;
	}

	@media (prefers-reduced-motion: reduce) {
		.dot {
			animation: none;
		}
	}
</style>
