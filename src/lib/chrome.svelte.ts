/**
 * Shared app-chrome state. The home route flips `editorMode` on once a photo
 * is selected so the layout can step its navigation back and hand the screen
 * to the image and its colors.
 */
export const chrome = $state({ editorMode: false });
