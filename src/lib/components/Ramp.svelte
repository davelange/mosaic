<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import {
		buildRamp,
		RAMP_STEPS,
		type RampStep,
		STEP_LIGHTNESS,
	} from '$lib/color/ramp';

	let { hex }: { hex: string } = $props();

	const ramp = $derived(buildRamp(hex));

	let copiedStep = $state<RampStep | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function copy(step: RampStep) {
		copiedStep = (await copyText(ramp[step])) ? step : null;
		clearTimeout(timer);
		timer = setTimeout(() => {
			copiedStep = null;
		}, 1200);
	}
</script>

<div class="strip" role="group" aria-label={`Tint and shade scale for ${hex}`}>
	{#each RAMP_STEPS as step, i (step)}
		<button
			class="cell"
			class:darkInk={STEP_LIGHTNESS[i] > 0.62}
			class:roundStart={i === 0}
			class:roundEnd={i === RAMP_STEPS.length - 1}
			style:background={ramp[step]}
			onclick={() => copy(step)}
			title={`Copy ${ramp[step]} (${step})`}
			aria-label={`Copy ${ramp[step]}, step ${step}`}
		>
			{#if copiedStep === step}
				<span class="copied" aria-hidden="true">✓</span>
			{/if}
		</button>
	{/each}
</div>

<style>
	/* A slimmer echo of the mosaic: same grout, tighter cells. */
	.strip {
		display: flex;
		gap: var(--grout-gap);
		padding: var(--grout-gap);
		background: var(--grout);
		border-radius: var(--radius-sm);
	}

	.cell {
		position: relative;
		flex: 1 1 0;
		min-width: 0;
		height: 1.4rem;
		border: none;
		padding: 0;
		cursor: pointer;
		transition: background-color 0.4s ease;
	}

	.cell.roundStart {
		border-top-left-radius: 4px;
		border-bottom-left-radius: 4px;
	}

	.cell.roundEnd {
		border-top-right-radius: 4px;
		border-bottom-right-radius: 4px;
	}

	.copied {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font-family: var(--font-mono);
		font-size: 0.7rem;
		line-height: 1;
		color: rgba(255, 255, 255, 0.92);
		text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
	}

	.cell.darkInk .copied {
		color: rgba(0, 0, 0, 0.68);
		text-shadow: none;
	}

	/* Taller cells where fingers do the tapping: at 360px the strip is
	   ~342px wide, so 11 cells land near 28px each — keep the height at
	   32px so the target stays comfortable. */
	@media (pointer: coarse), (max-width: 40rem) {
		.cell {
			height: 2rem;
		}
	}
</style>
