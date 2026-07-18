import { describe, expect, it } from 'vitest';
import { canRedo, canUndo, initHistory, push, redo, undo } from './history';

describe('history', () => {
	it('undo restores the prior state exactly, redo reapplies it', () => {
		let history = initHistory('a');
		history = push(history, 'b');
		history = push(history, 'c');

		expect(canUndo(history)).toBe(true);
		history = undo(history);
		expect(history.present).toBe('b');
		history = undo(history);
		expect(history.present).toBe('a');
		expect(canUndo(history)).toBe(false);

		history = redo(history);
		expect(history.present).toBe('b');
		history = redo(history);
		expect(history.present).toBe('c');
		expect(canRedo(history)).toBe(false);
	});

	it('is a no-op at the ends of the stack', () => {
		const history = initHistory('a');
		expect(undo(history)).toBe(history);
		expect(redo(history)).toBe(history);
	});

	it('pushing clears the redo branch', () => {
		let history = push(initHistory('a'), 'b');
		history = undo(history);
		history = push(history, 'c');
		expect(canRedo(history)).toBe(false);
		expect(history.present).toBe('c');
		expect(undo(history).present).toBe('a');
	});
});
