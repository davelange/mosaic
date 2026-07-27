<script lang="ts">
	import { byLightness } from '$lib/color';
	import { deletePalette, loadPalettes, type SavedPalette } from '$lib/storage';
	import { onMount } from 'svelte';

	let palettes = $state<SavedPalette[]>([]);

	onMount(() => {
		palettes = loadPalettes();
	});

	function remove(id: string) {
		deletePalette(id);
		palettes = loadPalettes();
	}
</script>

<p class="eyebrow">Your library</p>
<h1>Saved palettes</h1>

{#if palettes.length === 0}
	<p class="empty">
		Nothing saved in this browser yet. <a href="/">Develop one from a photo.</a>
	</p>
{:else}
	<ul>
		{#each palettes as palette (palette.id)}
			<li>
				<a class="open" href={`/?open=${palette.id}`}>
					{#if palette.thumbnail}
						<img src={palette.thumbnail} alt="" />
					{/if}
					<span class="strip">
						{#each [...palette.colors].sort(byLightness) as hex, i (i)}
							<span class="cell" style:background={hex}></span>
						{/each}
					</span>
					<time>{new Date(palette.createdAt).toLocaleDateString()}</time>
				</a>
				<button
					class="del"
					onclick={() => remove(palette.id)}
					title="Delete palette"
				>
					✕
				</button>
			</li>
		{/each}
	</ul>
{/if}

<style>
	h1 {
		font-family: var(--font-display);
		font-weight: 700;
		font-size: clamp(1.8rem, 5vw, 2.4rem);
		letter-spacing: -0.02em;
		margin: var(--space-2) 0 var(--space-4);
	}

	.empty {
		color: var(--mist);
	}

	.empty a {
		color: var(--chalk);
	}

	ul {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--grout-gap);
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2);
		background: var(--surface);
		border: 1px solid var(--grout);
		border-radius: var(--radius);
		transition: border-color 0.14s ease;
	}

	li:hover {
		border-color: var(--grout-hi);
	}

	.open {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		flex: 1;
		min-width: 0;
		text-decoration: none;
		color: var(--chalk);
	}

	img {
		width: 3rem;
		height: 3rem;
		object-fit: cover;
		border-radius: var(--radius-sm);
		border: 1px solid var(--grout);
		flex-shrink: 0;
	}

	/* A little mosaic strip, grout and all, echoing the editor band. */
	.strip {
		display: flex;
		gap: 2px;
		flex: 1;
		min-width: 0;
		height: 2.5rem;
		padding: 2px;
		background: var(--grout);
		border-radius: var(--radius-sm);
		overflow: hidden;
	}

	.cell {
		flex: 1;
	}

	.cell:first-child {
		border-top-left-radius: 3px;
		border-bottom-left-radius: 3px;
	}

	.cell:last-child {
		border-top-right-radius: 3px;
		border-bottom-right-radius: 3px;
	}

	time {
		font-family: var(--font-mono);
		color: var(--fog);
		font-size: 0.75rem;
		white-space: nowrap;
		flex-shrink: 0;
	}

	.del {
		width: 2rem;
		height: 2rem;
		border: 1px solid var(--grout);
		background: var(--raised);
		color: var(--fog);
		border-radius: var(--radius-sm);
		cursor: pointer;
		flex-shrink: 0;
		transition:
			color 0.14s ease,
			border-color 0.14s ease;
	}

	.del:hover {
		color: #e88b7d;
		border-color: var(--grout-hi);
	}

	@media (max-width: 30rem) {
		time {
			display: none;
		}
	}
</style>
