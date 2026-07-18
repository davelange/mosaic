<script lang="ts">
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

<h1>Saved palettes</h1>

{#if palettes.length === 0}
	<p class="empty">
		No saved palettes yet. <a href="/">Make one from a photo.</a>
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
						{#each palette.colors as hex, i (i)}
							<span class="cell" style:background={hex}></span>
						{/each}
					</span>
					<time>{new Date(palette.createdAt).toLocaleDateString()}</time>
				</a>
				<button onclick={() => remove(palette.id)} title="Delete palette">✕</button>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.empty {
		color: var(--muted);
	}

	ul {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.open {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		flex: 1;
		text-decoration: none;
		color: var(--fg);
	}

	img {
		width: 3rem;
		height: 3rem;
		object-fit: cover;
		border-radius: var(--radius);
		border: 1px solid var(--line);
	}

	.strip {
		display: flex;
		flex: 1;
		height: 2.5rem;
		border-radius: var(--radius);
		overflow: hidden;
		border: 1px solid var(--line);
	}

	.cell {
		flex: 1;
	}

	time {
		color: var(--muted);
		font-size: 0.85rem;
	}

	li button {
		border: 1px solid var(--line);
		background: var(--bg);
		border-radius: var(--radius);
		cursor: pointer;
		padding: var(--space-1) var(--space-2);
	}
</style>
