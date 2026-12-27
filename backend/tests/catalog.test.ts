import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	CatalogRequest,
	buildCatalog,
	getSimklListType,
	parseCatalogExtra,
} from '@/catalog';
import { getConfig } from '@/lib/config';
import { SimklAnimeType, StremioMediaType } from '@/lib/mediaTypes';
import { getTMDBMeta } from '@/tmdb';
import {
	CatalogType,
	SortOption,
	allSortOptions,
	catalogSortOptions,
} from '@shared/catalogs';

import {
	createMovie,
	createShow,
	tmdbMovie,
	tmdbShow,
} from './helpers/fixtures';

vi.mock('@/tmdb', () => ({ getTMDBMeta: vi.fn() }));

const createRequest = (
	overrides: Partial<CatalogRequest> = {},
): CatalogRequest => ({
	mediaType: StremioMediaType.Movie,
	catalogName: CatalogType.MOVIE_COMPLETED,
	skip: 0,
	sort: null,
	selectedCatalogs: [],
	...overrides,
});

const getNames = async (...args: Parameters<typeof buildCatalog>) =>
	(await buildCatalog(...args)).map(({ name }) => name);

beforeEach(() => {
	vi.mocked(getTMDBMeta).mockResolvedValue(null);
});

afterEach(() => {
	getConfig().rpdb.enabled = false;
});

describe('catalog request parsing', () => {
	it.each([
		[CatalogType.MOVIE_PLAN_TO_WATCH, 'plantowatch'],
		[CatalogType.SERIES_WATCHING, 'watching'],
		[CatalogType.ANIME_COMPLETED, 'completed'],
		['unknown', 'watching'],
	])('maps %s to %s', (catalog, expected) => {
		expect(getSimklListType(catalog)).toBe(expected);
	});

	it.each([
		[undefined, { skip: 0, sort: null }],
		['skip=50&Sort=Title', { skip: 50, sort: SortOption.TITLE }],
		['skip=-5', { skip: 0, sort: null }],
		['skip=abc&Sort=bad', { skip: 0, sort: null }],
	])('parses the extra value %s', (extra, expected) => {
		expect(parseCatalogExtra(extra)).toEqual(expected);
	});
});

describe('sorting and paging', () => {
	const movies = [
		createMovie('B', {
			year: 2001,
			user_rating: 5,
			last_watched_at: '2024-01-03',
			added_to_watchlist_at: '2024-01-01',
		}),
		createMovie('A', {
			year: 2003,
			user_rating: 9,
			last_watched_at: '2024-01-01',
			added_to_watchlist_at: '2024-01-02',
		}),
		createMovie('D', { year: 2002 }),
		createMovie('C', { year: 2002 }),
	];

	it.each([
		[SortOption.TITLE, ['A', 'B', 'C', 'D']],
		[SortOption.YEAR, ['A', 'C', 'D', 'B']],
		[SortOption.MY_RATING, ['A', 'B', 'C', 'D']],
		[SortOption.LAST_WATCHED, ['B', 'A', 'C', 'D']],
		[SortOption.RECENTLY_ADDED, ['A', 'B', 'C', 'D']],
	])('sorts by %s', async (sort, expected) => {
		expect(await getNames(createRequest({ sort }), { movies })).toEqual(
			expected,
		);
	});

	it('uses the sort saved for the catalog', async () => {
		const selectedCatalogs = [
			{ catalog: CatalogType.MOVIE_COMPLETED, sort: SortOption.YEAR },
		];

		expect(
			await getNames(createRequest({ selectedCatalogs }), { movies }),
		).toEqual(['A', 'C', 'D', 'B']);
	});

	it('uses the default sort of the catalog', async () => {
		expect(await getNames(createRequest(), { movies })).toEqual([
			'B',
			'A',
			'C',
			'D',
		]);
	});

	it('returns pages of 50 items', async () => {
		const manyMovies = Array.from({ length: 60 }, (_, index) =>
			createMovie(String(index).padStart(2, '0')),
		);

		expect(
			await getNames(createRequest(), { movies: manyMovies }),
		).toHaveLength(50);
		expect(
			await getNames(createRequest({ skip: 50 }), { movies: manyMovies }),
		).toEqual(['50', '51', '52', '53', '54', '55', '56', '57', '58', '59']);
	});

	it('returns nothing for an empty history or unknown type', async () => {
		expect(await buildCatalog(createRequest(), {})).toEqual([]);
		expect(
			await buildCatalog(
				createRequest({ mediaType: 'channel' as StremioMediaType }),
				{ movies },
			),
		).toEqual([]);
	});
});

describe('episode sorting', () => {
	const watching = (sort: SortOption) =>
		createRequest({
			mediaType: StremioMediaType.Series,
			catalogName: CatalogType.SERIES_WATCHING,
			sort,
		});
	const shows = [
		createShow('No data', { total_episodes_count: 0 }),
		createShow('Half', {
			total_episodes_count: 20,
			watched_episodes_count: 10,
			next_to_watch_info: { date: '2026-03-01T20:00:00-05:00' },
		}),
		createShow('Almost done', {
			total_episodes_count: 12,
			not_aired_episodes_count: 2,
			watched_episodes_count: 9,
			next_to_watch_info: { date: '2026-01-01T20:00:00-05:00' },
		}),
		createShow('Date unknown', {
			total_episodes_count: 100,
			watched_episodes_count: 1,
			next_to_watch_info: { date: null },
		}),
	];

	it.each([
		[
			SortOption.TOTAL_EPISODES,
			['Date unknown', 'Half', 'Almost done', 'No data'],
		],
		[SortOption.PROGRESS, ['Almost done', 'Half', 'Date unknown', 'No data']],
		[
			SortOption.NEXT_EPISODE,
			['Almost done', 'Half', 'Date unknown', 'No data'],
		],
	])('sorts by %s', async (sort, expected) => {
		expect(await getNames(watching(sort), { shows })).toEqual(expected);
	});
});

describe('sort options', () => {
	const { RECENTLY_ADDED, LAST_WATCHED, MY_RATING, YEAR, TITLE } = SortOption;
	const { TOTAL_EPISODES, PROGRESS, NEXT_EPISODE } = SortOption;
	const watched = [RECENTLY_ADDED, LAST_WATCHED, MY_RATING, YEAR, TITLE];
	const planned = [RECENTLY_ADDED, YEAR, TITLE];

	it.each([
		[CatalogType.MOVIE_PLAN_TO_WATCH, planned],
		[CatalogType.MOVIE_COMPLETED, watched],
		[CatalogType.SERIES_PLAN_TO_WATCH, [...planned, TOTAL_EPISODES]],
		[CatalogType.SERIES_COMPLETED, [...watched, TOTAL_EPISODES]],
		[
			CatalogType.SERIES_WATCHING,
			[...watched, TOTAL_EPISODES, PROGRESS, NEXT_EPISODE],
		],
		[CatalogType.ANIME_PLAN_TO_WATCH, [...planned, TOTAL_EPISODES]],
		[CatalogType.ANIME_COMPLETED, [...watched, TOTAL_EPISODES]],
		[
			CatalogType.ANIME_WATCHING,
			[...watched, TOTAL_EPISODES, PROGRESS, NEXT_EPISODE],
		],
	])('offers the right options for %s', (catalog, expected) => {
		expect(catalogSortOptions(catalog)).toEqual(expected);
	});

	it('keeps the positions that V1 links use', () => {
		expect(allSortOptions.slice(0, 5)).toEqual(watched);
	});
});

describe('catalog items', () => {
	const watchingSeries = createRequest({
		mediaType: StremioMediaType.Series,
		catalogName: CatalogType.SERIES_WATCHING,
	});
	const watchingAnime = createRequest({
		mediaType: StremioMediaType.Anime,
		catalogName: CatalogType.ANIME_WATCHING,
	});

	it('adds TMDB details to a movie', async () => {
		vi.mocked(getTMDBMeta).mockResolvedValue(tmdbMovie);

		expect(
			await buildCatalog(createRequest(), {
				movies: [createMovie('A', { ids: { tmdb: '5' } })],
			}),
		).toEqual([
			{
				id: 'tt-A',
				type: 'movie',
				name: 'A',
				poster: 'https://wsrv.nl/?url=https://simkl.in/posters/poster-A_m.webp',
				description: 'A movie.\n\nData by TMDB.',
				links: [
					{
						name: 'Simkl',
						category: 'Simkl',
						url: 'https://simkl.com/movies/10',
					},
				],
				genres: ['Drama'],
				releaseInfo: '2020',
			},
		]);
	});

	it('keeps the order when TMDB answers out of order', async () => {
		vi.mocked(getTMDBMeta).mockImplementation(async (id) => {
			await new Promise((resolve) => setTimeout(resolve, id === '1' ? 20 : 0));
			return tmdbMovie;
		});

		expect(
			await getNames(createRequest({ sort: SortOption.TITLE }), {
				movies: [
					createMovie('A', { ids: { tmdb: '1' } }),
					createMovie('B', { ids: { tmdb: '2' } }),
				],
			}),
		).toEqual(['A', 'B']);
	});

	it('uses RPDB posters when they are enabled', async () => {
		getConfig().rpdb.enabled = true;
		vi.mocked(getTMDBMeta).mockResolvedValue(tmdbMovie);

		const [item] = await buildCatalog(createRequest(), {
			movies: [createMovie('A', { ids: { tmdb: '5' } })],
		});

		expect(item.poster).toContain('api.ratingposterdb.com');
	});

	it('hides started shows that have no next episode', async () => {
		const shows = [
			createShow('Finished', {
				watched_episodes_count: 10,
				next_to_watch: null,
			}),
			createShow('Not started', { next_to_watch: null }),
			createShow('Active', { watched_episodes_count: 3 }),
		];

		expect(await getNames(watchingSeries, { shows })).toEqual([
			'Active',
			'Not started',
		]);
	});

	it('shows the next episode', async () => {
		vi.mocked(getTMDBMeta).mockResolvedValue(tmdbShow);

		const [item] = await buildCatalog(watchingSeries, {
			shows: [createShow('A', { ids: { tmdb: '6' } })],
		});

		expect(item.description).toBe(
			'Next episode to watch: S01E01\n\nA show.\n\nData by TMDB.',
		);
		expect(item.links[0].url).toBe('https://simkl.com/tv/10');
	});

	it.each([
		[SimklAnimeType.Movie, 'movie'],
		[SimklAnimeType.TV, 'series'],
	])('shows anime of type %s as a %s', async (animeType, expected) => {
		const [item] = await buildCatalog(watchingAnime, {
			anime: [createShow('A', { anime_type: animeType, ids: { tmdb: '6' } })],
		});

		expect(item.type).toBe(expected);
		expect(getTMDBMeta).toHaveBeenCalledWith('6', expected);
	});

	it('leaves out titles without an IMDb id', async () => {
		const ids = { imdb: undefined };

		expect(
			await getNames(createRequest(), {
				movies: [createMovie('A', { ids }), createMovie('B')],
			}),
		).toEqual(['B']);
		expect(
			await getNames(watchingSeries, { shows: [createShow('A', { ids })] }),
		).toEqual([]);
		expect(
			await getNames(watchingAnime, { anime: [createShow('A', { ids })] }),
		).toEqual([]);
	});
});
