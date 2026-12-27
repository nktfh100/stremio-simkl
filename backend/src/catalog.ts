import { getConfig } from '@/lib/config';
import {
	SimklAnimeType,
	StremioMediaType,
	convertStremioMediaTypeToSimkl,
} from '@/lib/mediaTypes';
import { generateRPDBPosterUrl, mediaHasRPDBPoster } from '@/rpdb';
import { CleanedTMDBMeta, getTMDBMeta } from '@/tmdb';
import { SimklHistoryResponse, SimklShow } from '@/types';
import { createReleaseInfo, generatePosterUrl, parseSortOption } from '@/utils';
import {
	CustomCatalogId,
	SelectedCatalog,
	SortOption,
	defaultCatalogSort,
	resolveSort,
} from '@shared/catalogs';

const CATALOG_PAGE_SIZE = 50;

type SimklItemMeta = {
	title: string;
	poster: string | null;
	year: number | null;
	ids: { simkl: number; imdb: string; tmdb?: string };
};

// Custom list titles have no watch data
export type SimklItem = Partial<Omit<SimklShow, 'show'>> &
	({ movie: SimklItemMeta } | { show: SimklItemMeta });

type SimklListType = (typeof simklListTypes)[keyof typeof simklListTypes];

export type CatalogItem = {
	id: string;
	type: StremioMediaType;
	name: string;
	poster: string;
	description: string;
	links: {
		name: string;
		category: string;
		url: string;
	}[];
	genres: string[];
	releaseInfo: string;
};

export type CatalogRequest = {
	mediaType: StremioMediaType;
	catalogName: string;
	skip: number;
	sort: SortOption | null;
	selectedCatalogs: SelectedCatalog[];
};

export const simklListTypes = {
	plan: 'plantowatch',
	watching: 'watching',
	completed: 'completed',
} as const;

export const getSimklListType = (catalogName: string): SimklListType =>
	simklListTypes[catalogName.split('-')[1] as keyof typeof simklListTypes] ??
	'watching';

export const parseCatalogExtra = (extra: string | undefined) => {
	const params = new URLSearchParams(extra);

	return {
		skip: Math.max(0, parseInt(params.get('skip') || '0') || 0),
		sort: parseSortOption(params.get('Sort')),
	};
};

const getItemMeta = (item: SimklItem) =>
	'movie' in item ? item.movie : item.show;

const toTimestamp = (date?: null | string) =>
	date ? new Date(date).getTime() : 0;

const getProgress = ({
	total_episodes_count = 0,
	not_aired_episodes_count = 0,
	watched_episodes_count = 0,
}: SimklItem) => {
	const airedEpisodes = total_episodes_count - not_aired_episodes_count;

	return airedEpisodes > 0 ? watched_episodes_count / airedEpisodes : 0;
};

const getNextEpisodeTime = (item: SimklItem) =>
	toTimestamp(item.next_to_watch_info?.date) || Number.MAX_SAFE_INTEGER;

type Comparator = (a: SimklItem, b: SimklItem) => number;

const byTitle: Comparator = (a, b) =>
	(getItemMeta(a)?.title || '').localeCompare(getItemMeta(b)?.title || '');

const titleFallback =
	(compare: Comparator): Comparator =>
	(a, b) =>
		compare(a, b) || byTitle(a, b);

const sortComparators: Record<SortOption, Comparator> = {
	[SortOption.RECENTLY_ADDED]: titleFallback(
		(a, b) =>
			toTimestamp(b.added_to_watchlist_at) -
			toTimestamp(a.added_to_watchlist_at),
	),
	[SortOption.LAST_WATCHED]: titleFallback(
		(a, b) => toTimestamp(b.last_watched_at) - toTimestamp(a.last_watched_at),
	),
	[SortOption.MY_RATING]: titleFallback(
		(a, b) => (b.user_rating || 0) - (a.user_rating || 0),
	),
	[SortOption.YEAR]: titleFallback(
		(a, b) => (getItemMeta(b)?.year || 0) - (getItemMeta(a)?.year || 0),
	),
	[SortOption.TITLE]: byTitle,
	[SortOption.TOTAL_EPISODES]: titleFallback(
		(a, b) => (b.total_episodes_count || 0) - (a.total_episodes_count || 0),
	),
	[SortOption.PROGRESS]: titleFallback(
		(a, b) => getProgress(b) - getProgress(a),
	),
	[SortOption.NEXT_EPISODE]: titleFallback(
		(a, b) => getNextEpisodeTime(a) - getNextEpisodeTime(b),
	),
	[SortOption.LIST_ORDER]: () => 0,
};

type CatalogList = {
	mediaType: StremioMediaType;
	listType: SimklListType | 'custom';
};

type ResolvedItem = CatalogList & {
	item: SimklItem;
	resolvedType: StremioMediaType;
	tmdbMeta: CleanedTMDBMeta | null;
};

const simklPagePaths: Record<StremioMediaType, string> = {
	[StremioMediaType.Movie]: 'movies',
	[StremioMediaType.Series]: 'tv',
	[StremioMediaType.Anime]: 'anime',
};

const isFinishedShow = (
	item: SimklItem,
	{ mediaType, listType }: CatalogList,
) =>
	mediaType === StremioMediaType.Series &&
	listType === 'watching' &&
	item.watched_episodes_count != 0 &&
	!item.next_to_watch;

const hasImdbId = (item: SimklItem) => Boolean(getItemMeta(item).ids.imdb);

const buildDescription = ({
	item,
	listType,
	resolvedType,
	tmdbMeta,
}: ResolvedItem) => {
	const nextEpisode = item.next_to_watch;
	const showNextEpisode =
		resolvedType === StremioMediaType.Series &&
		listType === 'watching' &&
		nextEpisode;

	return [
		showNextEpisode ? `Next episode to watch: ${nextEpisode}\n\n` : '',
		tmdbMeta ? `${tmdbMeta.overview}\n\nData by TMDB.` : '',
	].join('');
};

const getPosterUrl = ({ item, mediaType, tmdbMeta }: ResolvedItem) => {
	const { ids, poster } = getItemMeta(item);

	return getConfig().rpdb.enabled && mediaHasRPDBPoster(mediaType, tmdbMeta)
		? generateRPDBPosterUrl(ids.imdb)
		: generatePosterUrl(poster);
};

const toCatalogItem = async (
	item: SimklItem,
	list: CatalogList,
): Promise<CatalogItem> => {
	const { mediaType } = list;
	const { ids, title } = getItemMeta(item);
	const resolvedType =
		mediaType === StremioMediaType.Anime
			? item.anime_type === SimklAnimeType.Movie
				? StremioMediaType.Movie
				: StremioMediaType.Series
			: mediaType;
	const tmdbMeta = ids.tmdb ? await getTMDBMeta(ids.tmdb, resolvedType) : null;
	const resolvedItem = { ...list, item, resolvedType, tmdbMeta };

	return {
		id: ids.imdb,
		type: resolvedType,
		name: title,
		poster: getPosterUrl(resolvedItem),
		description: buildDescription(resolvedItem),
		links: [
			{
				name: 'Simkl',
				category: 'Simkl',
				url: `https://simkl.com/${simklPagePaths[mediaType]}/${ids.simkl}`,
			},
		],
		genres: tmdbMeta?.genres.map((genre) => genre.name) ?? [],
		releaseInfo: createReleaseInfo(resolvedType, tmdbMeta),
	};
};

const buildPage = (
	items: SimklItem[],
	list: CatalogList,
	sort: SortOption,
	skip: number,
) =>
	Promise.all(
		items
			.filter((item) => hasImdbId(item) && !isFinishedShow(item, list))
			.sort(sortComparators[sort])
			.slice(skip, skip + CATALOG_PAGE_SIZE)
			.map((item) => toCatalogItem(item, list)),
	);

const getSavedSort = (catalogName: string, catalogs: SelectedCatalog[]) =>
	catalogs.find(({ catalog }) => catalog === catalogName)?.sort;

export const buildCatalog = async (
	{ mediaType, catalogName, skip, sort, selectedCatalogs }: CatalogRequest,
	userHistory: SimklHistoryResponse,
): Promise<CatalogItem[]> => {
	const simklMediaType = convertStremioMediaTypeToSimkl(mediaType);
	if (!simklMediaType) return [];

	const list = { mediaType, listType: getSimklListType(catalogName) };
	const defaultSort =
		getSavedSort(catalogName, selectedCatalogs) ??
		defaultCatalogSort(catalogName);

	return buildPage(
		userHistory[simklMediaType] || [],
		list,
		sort || defaultSort,
		skip,
	);
};

export const buildCustomCatalog = (
	{
		mediaType,
		catalogName,
		skip,
		sort,
		selectedCatalogs,
	}: CatalogRequest & { catalogName: CustomCatalogId },
	items: SimklItem[],
): Promise<CatalogItem[]> =>
	buildPage(
		items,
		{ mediaType, listType: 'custom' },
		resolveSort(
			catalogName,
			sort ?? getSavedSort(catalogName, selectedCatalogs),
		),
		skip,
	);
