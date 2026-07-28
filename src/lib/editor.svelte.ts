import {
	canRedo,
	canUndo,
	type History,
	initHistory,
	push,
	redo as redoHistory,
	undo as undoHistory,
} from '$lib/history';
import type { PaletteState, Transformation } from '$lib/transform';

/**
 * Reactive wrapper around the palette history. Applying a transformation is
 * the only write path; no-op transformations (identity return) are not
 * recorded.
 */
export class EditorStore {
	#history: History<PaletteState> = $state(
		initHistory<PaletteState>({
			colors: [],
			pool: null,
			families: [],
			cursor: 0,
		}),
	);

	constructor(initial: PaletteState) {
		this.#history = initHistory(initial);
	}

	/**
	 * A state being shown but not yet recorded. A control that streams
	 * values while dragging would otherwise push one history entry per
	 * frame; instead it previews freely and commits once on release.
	 */
	#preview: PaletteState | null = $state(null);
	/** What the preview is computed from — the last recorded state. */
	#previewBase: PaletteState | null = null;

	get state(): PaletteState {
		return this.#preview ?? this.#history.present;
	}

	get hexes(): string[] {
		return this.state.colors.map((color) => color.hex);
	}

	get canUndo(): boolean {
		return canUndo(this.#history);
	}

	get canRedo(): boolean {
		return canRedo(this.#history);
	}

	apply(transformation: Transformation): void {
		// Any other edit lands on top of what is on screen, so fold a live
		// preview in first rather than silently discarding it.
		this.commit();
		const next = transformation(this.state);
		if (next === this.state) return;
		this.#history = push(this.#history, next);
	}

	/**
	 * Show the result of a transformation without recording it. Always
	 * computed from the last recorded state, so a stream of previews neither
	 * compounds nor pollutes undo.
	 */
	preview(transformation: Transformation): void {
		this.#previewBase ??= this.#history.present;
		this.#preview = transformation(this.#previewBase);
	}

	/** Record the live preview, if any, as a single history entry. */
	commit(): void {
		const preview = this.#preview;
		const base = this.#previewBase;
		this.#preview = null;
		this.#previewBase = null;
		if (!preview || preview === base) return;
		this.#history = push(this.#history, preview);
	}

	/** Drop the live preview and fall back to the recorded state. */
	cancel(): void {
		this.#preview = null;
		this.#previewBase = null;
	}

	undo(): void {
		this.cancel();
		this.#history = undoHistory(this.#history);
	}

	redo(): void {
		this.cancel();
		this.#history = redoHistory(this.#history);
	}
}
