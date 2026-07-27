<script lang="ts">
	import { onMount } from 'svelte';
	import {
		type GradientBackground,
		startGradientBackground,
	} from '$lib/shader';

	let { colors }: { colors: string[] } = $props();

	let canvas = $state<HTMLCanvasElement>();
	// Null when WebGL is unavailable — the flat page background stays.
	let gradient = $state<GradientBackground | null>(null);

	onMount(() => {
		if (!canvas) return;
		gradient = startGradientBackground(canvas);
		return () => gradient?.stop();
	});

	$effect(() => {
		gradient?.setColors(colors);
	});
</script>

<canvas
	bind:this={canvas}
	class="shader-bg"
	class:ready={gradient}
	aria-hidden="true"
></canvas>

<style>
	.shader-bg {
		position: fixed;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
		pointer-events: none;
		opacity: 0;
		transition: opacity 1.4s ease;
	}

	.shader-bg.ready {
		opacity: 1;
	}
</style>
