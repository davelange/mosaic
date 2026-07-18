import { decodePalette } from '$lib/codec';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params }) => ({
	result: decodePalette(params.colors),
});
