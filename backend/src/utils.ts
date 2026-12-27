import {
	CleanedTMDBMovie,
	CleanedTMDBShow,
	TMDBMovieResponse,
	TMDBShowResponse,
} from '@/types';
import {
	CustomCatalog,
	SelectedCatalog,
	SortOption,
	allCatalogs,
	allSortOptions,
	customCatalogTypes,
	isCustomCatalogId,
	resolveSort,
} from '@shared/catalogs';
import { StremioMediaType } from './lib/mediaTypes';

const simklCacheUrl = 'https://wsrv.nl/?url=https://simkl.in';
export function generatePosterUrl(poster: string | null): string {
	if (!poster) {
		return `${simklCacheUrl}/poster_no_pic.png`;
	}

	return `${simklCacheUrl}/posters/${poster}_m.webp`;
}

export function slugify(str: string | undefined): string {
	if (!str) return '';

	return str
		.toLowerCase()
		.replace(/[^\w ]+/g, '')
		.replace(/ +/g, '_');
}

export function createReleaseInfo(
	mediaType: StremioMediaType,
	tmdbMeta: CleanedTMDBMovie | CleanedTMDBShow | null,
): string {
	if (!tmdbMeta) return '';

	if (mediaType === StremioMediaType.Movie) {
		return extractYear((tmdbMeta as CleanedTMDBMovie).release_date);
	}

	const firstAirDate = (tmdbMeta as CleanedTMDBShow).first_air_date;
	const lastAirDate = (tmdbMeta as CleanedTMDBShow).last_air_date;

	if (!firstAirDate) return '';

	const firstAirYear = extractYear(firstAirDate);
	const lastAirYear = extractYear(lastAirDate);

	if ((tmdbMeta as CleanedTMDBShow).in_production) {
		return firstAirYear + ' - Present';
	}

	if (firstAirYear === lastAirYear) {
		return firstAirYear;
	}

	return `${firstAirYear} - ${lastAirYear}`;
}

function extractYear(releaseInfo: string): string {
	if (!releaseInfo) return '';

	return releaseInfo.split('-')[0];
}

export function cleanTMDBShowMeta(meta: TMDBShowResponse): CleanedTMDBShow {
	return {
		id: meta.id,
		first_air_date: meta.first_air_date,
		last_air_date: meta.last_air_date,
		genres: meta.genres,
		in_production: meta.in_production,
		overview: meta.overview,
		status: meta.status,
	};
}

export function cleanTMDBMovieMeta(meta: TMDBMovieResponse): CleanedTMDBMovie {
	return {
		id: meta.id,
		release_date: meta.release_date,
		genres: meta.genres,
		overview: meta.overview,
		status: meta.status,
	};
}

const maxCatalogNameLength = 200;

const isValidCustomCatalog = (entry: any): entry is CustomCatalog =>
	isCustomCatalogId(entry.catalog) &&
	typeof entry.name === 'string' &&
	customCatalogTypes.includes(entry.type);

export function validateCatalogs(catalogs: any[]): SelectedCatalog[] {
	const valid = catalogs
		.map((entry) => (typeof entry === 'string' ? { catalog: entry } : entry))
		.filter(
			(entry) =>
				entry &&
				(allCatalogs.includes(entry.catalog) || isValidCustomCatalog(entry)),
		)
		.map((entry) => ({
			catalog: entry.catalog,
			sort: resolveSort(entry.catalog, entry.sort),
			...(isValidCustomCatalog(entry) && {
				name: entry.name.slice(0, maxCatalogNameLength),
				type: entry.type,
			}),
		}));

	const byCatalog = new Map(valid.map((entry) => [entry.catalog, entry]));

	return [...byCatalog.values()];
}

export function parseSortOption(sort: string | null): SortOption | null {
	return allSortOptions.find((option) => option === sort) ?? null;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

export function nowSeconds(): number {
	return Math.floor(Date.now() / 1000);
}
