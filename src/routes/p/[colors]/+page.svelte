<script lang="ts">
	import Editor from '$lib/components/Editor.svelte';
	import { EditorStore } from '$lib/editor.svelte';
	import { createPalette } from '$lib/transform';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const store = $derived(
		data.result.ok
			? new EditorStore(createPalette(data.result.colors, null))
			: null,
	);
</script>

{#if store}
	<h1>Shared palette</h1>
	<p class="note">
		Shared links carry colors only — re-rolling needs the source image.
		<a href="/">Start from a new photo</a>
	</p>
	<Editor {store} />
{:else}
	<h1>Invalid palette link</h1>
	{#if !data.result.ok}
		<p>{data.result.error}</p>
	{/if}
	<p><a href="/">Start a new palette</a></p>
{/if}

<style>
	.note {
		color: var(--mist);
	}
</style>
