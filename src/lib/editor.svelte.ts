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

	get state(): PaletteState {
		return this.#history.present;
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
		const next = transformation(this.state);
		if (next === this.state) return;
		this.#history = push(this.#history, next);
	}

	undo(): void {
		this.#history = undoHistory(this.#history);
	}

	redo(): void {
		this.#history = redoHistory(this.#history);
	}
}
