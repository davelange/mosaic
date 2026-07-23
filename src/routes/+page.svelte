<script lang="ts">
	import Editor from '$lib/components/Editor.svelte';
	import UploadSurface from '$lib/components/UploadSurface.svelte';
	import { EditorStore } from '$lib/editor.svelte';
	import { extractFromImage } from '$lib/extract';
	import { pickDefaultPalette } from '$lib/extract/rank';
	import { loadPalettes } from '$lib/storage';
	import { createPalette, DEFAULT_COLORS, type PaletteState } from '$lib/transform';
	import { onMount } from 'svelte';

	interface Session {
		store: EditorStore;
		previewUrl: string | null;
		thumbnail: string | null;
	}

	let session = $state<Session | null>(null);
	let busy = $state(false);
	let error = $state('');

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
	});

	async function handleImage(blob: Blob) {
		busy = true;
		error = '';
		try {
			const result = await extractFromImage(blob);
			const defaults = pickDefaultPalette(result.pool, DEFAULT_COLORS);
			if (session?.previewUrl) URL.revokeObjectURL(session.previewUrl);
			session = {
				store: new EditorStore(createPalette(defaults, result.pool)),
				previewUrl: result.previewUrl,
				thumbnail: result.thumbnail,
			};
		} catch (err) {
			session = null;
			error = err instanceof Error ? err.message : 'Could not read that image.';
		} finally {
			busy = false;
		}
	}
</script>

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
{/if}

<UploadSurface
	onimage={handleImage}
	onreject={(message) => {
		error = message;
	}}
/>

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
	<Editor store={session.store} thumbnail={session.thumbnail} />
{/if}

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

	@media (prefers-reduced-motion: reduce) {
		.dot {
			animation: none;
		}
	}
</style>
