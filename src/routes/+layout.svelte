<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<header>
	<a href="/" class="brand">Paleta</a>
	<nav>
		<a href="/p/">Saved</a>
	</nav>
</header>

<main>
	{@render children()}
</main>

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--line);
	}

	.brand {
		font-weight: 700;
		text-decoration: none;
		color: var(--fg);
	}

	nav a {
		color: var(--muted);
	}

	main {
		max-width: 48rem;
		margin: 0 auto;
		padding: var(--space-3);
	}
</style>
