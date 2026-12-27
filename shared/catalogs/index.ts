export enum SortOption {
	RECENTLY_ADDED = 'Recently Added',
	LAST_WATCHED = 'Last Watched',
	MY_RATING = 'My Rating',
	YEAR = 'Year',
	TITLE = 'Title',
	TOTAL_EPISODES = 'Total Episodes',
	PROGRESS = 'My Progress',
	NEXT_EPISODE = 'Next Episode Date',
	LIST_ORDER = 'List Order',
}

// V1 links store sort options by position, so only add new ones at the end
export const allSortOptions = Object.values(SortOption);

export enum CatalogType {
	MOVIE_PLAN_TO_WATCH = 'simkl-plan-to-watch-movie',
	MOVIE_COMPLETED = 'simkl-completed-movie',
	SERIES_WATCHING = 'simkl-watching',
	SERIES_PLAN_TO_WATCH = 'simkl-plan-to-watch-series',
	SERIES_COMPLETED = 'simkl-completed-series',
	ANIME_WATCHING = 'simkl-watching-anime',
	ANIME_PLAN_TO_WATCH = 'simkl-plan-to-watch-anime',
	ANIME_COMPLETED = 'simkl-completed-anime',
}

export const allCatalogs = Object.values(CatalogType);

export const defaultCatalogs = [
	CatalogType.MOVIE_PLAN_TO_WATCH,
	CatalogType.SERIES_WATCHING,
	CatalogType.SERIES_PLAN_TO_WATCH,
];

const frontendCatalogNames: Record<CatalogType, string> = {
	[CatalogType.MOVIE_PLAN_TO_WATCH]: 'Movies Plan To Watch',
	[CatalogType.MOVIE_COMPLETED]: 'Movies Completed',
	[CatalogType.SERIES_WATCHING]: 'Series Watching',
	[CatalogType.SERIES_PLAN_TO_WATCH]: 'Series Plan To Watch',
	[CatalogType.SERIES_COMPLETED]: 'Series Completed',
	[CatalogType.ANIME_WATCHING]: 'Anime Watching',
	[CatalogType.ANIME_PLAN_TO_WATCH]: 'Anime Plan To Watch',
	[CatalogType.ANIME_COMPLETED]: 'Anime Completed',
};

export type BuiltInCatalog = {
	catalog: CatalogType;
	sort: SortOption;
};

const customCatalogPrefix = 'simkl-list-';

const customCatalogPattern = new RegExp(`^${customCatalogPrefix}\\d+$`);

export type CustomCatalogId = `${typeof customCatalogPrefix}${number}`;

export const customCatalogTypes = ['movie', 'series', 'anime'] as const;

export type CustomCatalog = {
	catalog: CustomCatalogId;
	sort: SortOption;
	name: string;
	type: (typeof customCatalogTypes)[number];
};

export type SelectedCatalog = BuiltInCatalog | CustomCatalog;

export type CatalogId = SelectedCatalog['catalog'];

export const toCustomCatalogId = (listId: number): CustomCatalogId =>
	`${customCatalogPrefix}${listId}`;

export const isCustomCatalogId = (
	catalog: unknown,
): catalog is CustomCatalogId =>
	typeof catalog === 'string' && customCatalogPattern.test(catalog);

export const getCustomListId = (catalog: CustomCatalogId) =>
	Number(catalog.slice(customCatalogPrefix.length));

export const isCustomCatalog = (
	entry: SelectedCatalog,
): entry is CustomCatalog => isCustomCatalogId(entry.catalog);

const isPlanToWatch = (catalog: string) => catalog.includes('plan-to-watch');

const isMovieCatalog = (catalog: string) => catalog.endsWith('-movie');

const isWatching = (catalog: string) => catalog.includes('watching');

const builtInSortOptions = (catalog: string) => [
	SortOption.RECENTLY_ADDED,
	...(isPlanToWatch(catalog)
		? []
		: [SortOption.LAST_WATCHED, SortOption.MY_RATING]),
	SortOption.YEAR,
	SortOption.TITLE,
	...(isMovieCatalog(catalog) ? [] : [SortOption.TOTAL_EPISODES]),
	...(isWatching(catalog)
		? [SortOption.PROGRESS, SortOption.NEXT_EPISODE]
		: []),
];

const customSortOptions = [
	SortOption.LIST_ORDER,
	SortOption.YEAR,
	SortOption.TITLE,
];

export const catalogSortOptions = (catalog: string) =>
	isCustomCatalogId(catalog) ? customSortOptions : builtInSortOptions(catalog);

export const defaultCatalogSort = (catalog: string) => {
	if (isCustomCatalogId(catalog)) return SortOption.LIST_ORDER;

	return isPlanToWatch(catalog) ? SortOption.YEAR : SortOption.LAST_WATCHED;
};

export const resolveSort = (catalog: string, sort?: SortOption | null) =>
	catalogSortOptions(catalog).find((option) => option === sort) ??
	defaultCatalogSort(catalog);

export const toSelectedCatalogs = (catalogs: CatalogType[]): BuiltInCatalog[] =>
	catalogs.map((catalog) => ({ catalog, sort: defaultCatalogSort(catalog) }));

const customCatalogTypeNames: Record<CustomCatalog['type'], string> = {
	movie: 'Movies',
	series: 'Series',
	anime: 'Anime',
};

export const getCatalogLabel = (entry: SelectedCatalog) =>
	isCustomCatalog(entry)
		? `${entry.name} (${customCatalogTypeNames[entry.type]})`
		: frontendCatalogNames[entry.catalog];

export const defaultSelectedCatalogs = toSelectedCatalogs(defaultCatalogs);

export const catalogExtra = (catalog: string, sort: SortOption) => [
	{
		name: 'skip',
		isRequired: false,
	},
	{
		name: 'Sort',
		isRequired: false,
		// Stremio preselects the first option
		options: [
			sort,
			...catalogSortOptions(catalog).filter((option) => option !== sort),
		],
	},
];

export const catalogsData = {
	[CatalogType.MOVIE_PLAN_TO_WATCH]: {
		id: CatalogType.MOVIE_PLAN_TO_WATCH,
		type: 'movie',
		name: 'SIMKL Plan To Watch',
	},
	[CatalogType.MOVIE_COMPLETED]: {
		id: CatalogType.MOVIE_COMPLETED,
		type: 'movie',
		name: 'SIMKL Completed',
	},
	[CatalogType.SERIES_WATCHING]: {
		id: CatalogType.SERIES_WATCHING,
		type: 'series',
		name: 'SIMKL Watching',
	},
	[CatalogType.SERIES_PLAN_TO_WATCH]: {
		id: CatalogType.SERIES_PLAN_TO_WATCH,
		type: 'series',
		name: 'SIMKL Plan To Watch',
	},
	[CatalogType.SERIES_COMPLETED]: {
		id: CatalogType.SERIES_COMPLETED,
		type: 'series',
		name: 'SIMKL Completed',
	},
	[CatalogType.ANIME_WATCHING]: {
		id: CatalogType.ANIME_WATCHING,
		type: 'anime',
		name: 'SIMKL Watching',
	},
	[CatalogType.ANIME_PLAN_TO_WATCH]: {
		id: CatalogType.ANIME_PLAN_TO_WATCH,
		type: 'anime',
		name: 'SIMKL Plan To Watch',
	},
	[CatalogType.ANIME_COMPLETED]: {
		id: CatalogType.ANIME_COMPLETED,
		type: 'anime',
		name: 'SIMKL Completed',
	},
};
