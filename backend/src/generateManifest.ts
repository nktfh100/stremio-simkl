import { slugify } from '@/utils';
import {
	SelectedCatalog,
	catalogExtra,
	catalogsData,
	isCustomCatalog,
} from '@shared/catalogs';
import { ADDON_VERSION } from '@shared/version';

const catalogDetails = (entry: SelectedCatalog) =>
	isCustomCatalog(entry)
		? { id: entry.catalog, type: entry.type, name: `SIMKL ${entry.name}` }
		: catalogsData[entry.catalog];

export default function generateManifest(
	user: string,
	selectedCatalogs: SelectedCatalog[],
	configured: boolean = true,
) {
	let description = `Unofficial addon to display your Simkl Watchlists in Stremio, by @nktfh100`;

	if (!user) {
		user = 'unknown';
	}

	if (configured) {
		description += ` (SIMKL user - ${user})`;
	}

	let id = 'com.nktfh100.stremiosimkl';

	if (configured) {
		id += '.' + slugify(user);
	}
	const catalogs = selectedCatalogs
		.filter((entry) => !!catalogDetails(entry))
		.map((entry) => ({
			...catalogDetails(entry),
			extra: catalogExtra(entry.catalog, entry.sort),
		}));

	return {
		id,
		version: ADDON_VERSION,
		name: 'Simkl Watchlists',
		description,
		logo: 'https://eu.simkl.in/img_favicon/v2/favicon-192x192.png',
		catalogs,
		resources: ['catalog'],
		types: ['movie', 'series', 'anime'],
		behaviorHints: {
			configurable: true,
			configurationRequired: !configured,
		},
	};
}
