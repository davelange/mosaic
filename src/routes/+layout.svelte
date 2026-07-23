<script lang="ts">
	import '@fontsource/space-grotesk/400.css';
	import '@fontsource/space-grotesk/500.css';
	import '@fontsource/space-grotesk/700.css';
	import '@fontsource/space-mono/400.css';
	import '@fontsource/space-mono/700.css';
	import '../app.css';
	import { chrome } from '$lib/chrome.svelte';
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if !chrome.editorMode}
	<header>
		<a href="/" class="brand">
			<span class="mark" aria-hidden="true">
				<span></span><span></span>
				<span></span><span></span>
			</span>
			Mosaic
		</a>
		<nav>
			<a href="/p">Saved</a>
		</nav>
	</header>
{/if}

<main class:editor={chrome.editorMode}>
	{@render children()}
</main>

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		max-width: 52rem;
		margin: 0 auto;
		padding: var(--space-3) var(--space-3);
	}

	main {
		height: 100%;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: 700;
		font-size: 1.05rem;
		letter-spacing: -0.01em;
		text-decoration: none;
		color: var(--chalk);
	}

	/* Four tesserae set in grout — the wordmark's mosaic. */
	.mark {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 2px;
		width: 1.15rem;
		height: 1.15rem;
		padding: 2px;
		background: var(--grout);
		border-radius: 4px;
	}

	.mark span {
		border-radius: 1px;
	}

	.mark span:nth-child(1) {
		background: var(--chalk);
	}
	.mark span:nth-child(2) {
		background: var(--fog);
	}
	.mark span:nth-child(3) {
		background: var(--mist);
	}
	.mark span:nth-child(4) {
		background: var(--safelight);
	}

	nav a {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--fog);
		text-decoration: none;
		transition: color 0.14s ease;
	}

	nav a:hover {
		color: var(--chalk);
	}

	main {
		max-width: 52rem;
		margin: 0 auto;
		padding: var(--space-3) var(--space-3) var(--space-5);
	}

	/* In editor view the navbar is gone; leave room for the floating close. */
	main.editor {
		padding-top: 4rem;
	}
</style>
