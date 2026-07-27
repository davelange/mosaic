<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import {
		buildRamp,
		RAMP_STEPS,
		type RampStep,
		STEP_LIGHTNESS,
	} from '$lib/color/ramp';

	let {
		hex,
		first = false,
		last = false,
	}: { hex: string; first?: boolean; last?: boolean } = $props();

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
			class:bottomStart={first && i === RAMP_STEPS.length - 1}
			class:bottomEnd={last && i === RAMP_STEPS.length - 1}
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
	/* A test strip for the swatch above: the same color at stepped
	   exposures, hanging inside the mosaic's own grout. */
	.strip {
		display: flex;
		flex-direction: column;
		gap: var(--grout-gap);
	}

	.cell {
		position: relative;
		width: 100%;
		height: 1.25rem;
		border: none;
		padding: 0;
		cursor: pointer;
		transition: background-color 0.4s ease;
	}

	/* The strip ends the mosaic when open: outer bottom corners follow
	   the same small radius the swatch faces use. */
	.cell.bottomStart {
		border-bottom-left-radius: var(--radius-sm);
	}

	.cell.bottomEnd {
		border-bottom-right-radius: var(--radius-sm);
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

	/* Columns are finger-wide, so height is the tap-target axis. */
	@media (pointer: coarse) {
		.cell {
			height: 1.5rem;
		}
	}
</style>
