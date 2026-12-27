import nock from 'nock';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import getClient from '@/cache';
import { installationRepo } from '@/db/installationRepo';
import { getTMDBMeta } from '@/tmdb';
import {
	CatalogType,
	CustomCatalog,
	SortOption,
	toCustomCatalogId,
} from '@shared/catalogs';

import { app, setupStorage } from './helpers/app';
import {
	SIMKL_API,
	addonKey,
	createInstallation,
	day,
} from './helpers/fixtures';
import { redis, store } from './helpers/redis';

vi.mock('@/cache', () => ({ default: vi.fn() }));
vi.mock('@/tmdb', () => ({ getTMDBMeta: vi.fn() }));

setupStorage();

const indexKey = 'simkl:custom-lists:1';
const listKey = 'simkl:custom-list:1:7';

const createList = (fields: object = {}) => ({
	id: 7,
	name: 'Sci-fi',
	media_type: 'movies',
	type: 'regular',
	updated_at: 'monday',
	...fields,
});

const createItem = (title: string, fields: object = {}) => ({
	title,
	year: 2000,
	poster: null,
	ids: { simkl_id: 10, imdb: `tt-${title}`, tmdb: '5' },
	...fields,
});

const simklGet = (path: string, query: Record<string, string> = {}) =>
	nock(SIMKL_API)
		.get(path)
		.query((actual) =>
			Object.entries(query).every(([name, value]) => actual[name] === value),
		);

const mockActivities = (all: string | null = 'monday') =>
	simklGet('/sync/activities').reply(200, { custom_lists: { lists: { all } } });

const mockAccount = (type = 'pro') =>
	simklGet('/users/settings').reply(200, { account: { type } });

const mockIndex = (lists: object[] = [createList()]) => {
	mockAccount();
	return simklGet('/lists/user/1', {
		followed: 'true',
		collaborants: 'true',
	}).reply(200, { pagination: { total_pages: 1 }, lists });
};

const mockItems = (items: object[], page = 1, totalPages = 1) =>
	simklGet('/lists/7', { page: String(page) }).reply(200, {
		pagination: { total_pages: totalPages },
		items,
	});

const getLists = async () =>
	(await request(app).get(`/api/setup/${addonKey}/lists`).expect(200)).body
		.customCatalogs;

const getMetas = async (extra = '', type = 'movie') =>
	(
		await request(app)
			.get(`/v2/${addonKey}/catalog/${type}/simkl-list-7${extra}.json`)
			.expect(200)
	).body.metas;

const getNames = async (extra = '') =>
	(await getMetas(extra)).map(({ name }: { name: string }) => name);

const customCatalog: CustomCatalog = {
	catalog: toCustomCatalogId(7),
	sort: SortOption.LIST_ORDER,
	name: 'Sci-fi',
	type: 'movie',
};

beforeEach(() => {
	store.clear();
	redis.set.mockClear();
	vi.mocked(getClient).mockReturnValue(redis as never);
	vi.mocked(getTMDBMeta).mockResolvedValue(null);
	createInstallation();
});

describe('custom lists on the setup page', () => {
	it('returns supported lists', async () => {
		mockActivities();
		mockIndex([
			createList(),
			createList({ id: 8, media_type: 'tv' }),
			createList({ id: 9, media_type: 'anime' }),
			createList({ id: 10, media_type: 'manga' }),
		]);

		expect(await getLists()).toEqual([
			customCatalog,
			{ ...customCatalog, catalog: 'simkl-list-8', type: 'series' },
			{ ...customCatalog, catalog: 'simkl-list-9', type: 'anime' },
		]);
	});

	it('returns nothing for a free account', async () => {
		mockActivities();
		mockAccount('free');

		expect(await getLists()).toEqual([]);
	});

	it('returns nothing when Simkl says that lists are premium only', async () => {
		mockActivities();
		mockAccount();
		simklGet('/lists/user/1').reply(200, { error: 'premium_only' });

		expect(await getLists()).toEqual([]);
	});

	it('works without Redis', async () => {
		vi.mocked(getClient).mockReturnValue(undefined);
		mockIndex();

		expect(await getLists()).toEqual([customCatalog]);
	});

	it('returns 404 for an unknown installation', async () => {
		await request(app).get('/api/setup/short/lists').expect(404);
	});

	it('returns 502 when Simkl fails', async () => {
		simklGet('/sync/activities').reply(500);

		await request(app).get(`/api/setup/${addonKey}/lists`).expect(502);
	});

	it('saves a list and adds it to the manifest', async () => {
		const { body } = await request(app)
			.put(`/api/setup/${addonKey}`)
			.send({
				selectedCatalogs: [
					{ ...customCatalog, sort: 'My Rating', unknown: true },
					{ ...customCatalog, catalog: 'simkl-list-x' },
					{ ...customCatalog, catalog: 'simkl-list-8', type: 'channel' },
					{ catalog: 'simkl-list-9' },
					{ catalog: CatalogType.MOVIE_COMPLETED, sort: SortOption.TITLE },
				],
			})
			.expect(200);
		const manifest = await request(app).get(`/v2/${addonKey}/manifest.json`);

		expect(body.selectedCatalogs).toEqual([
			customCatalog,
			{ catalog: CatalogType.MOVIE_COMPLETED, sort: SortOption.TITLE },
		]);
		expect(manifest.body.catalogs[0]).toEqual({
			id: 'simkl-list-7',
			type: 'movie',
			name: 'SIMKL Sci-fi',
			extra: [
				{ name: 'skip', isRequired: false },
				{
					name: 'Sort',
					isRequired: false,
					options: ['List Order', 'Year', 'Title'],
				},
			],
		});
	});
});

describe('custom list catalog', () => {
	const items = [
		createItem('B', { year: 1990 }),
		createItem('C', { year: 2010 }),
		createItem('No IMDb', { ids: { simkl_id: 11 } }),
		createItem('A', { year: 2000 }),
	];

	it('sorts the list and downloads it once', async () => {
		mockActivities();
		mockIndex();
		mockItems(items);

		expect(await getNames()).toEqual(['B', 'C', 'A']);
		expect(await getNames('/Sort=Title')).toEqual(['A', 'B', 'C']);
		expect(await getNames('/Sort=Year')).toEqual(['C', 'A', 'B']);
		expect(await getNames('/skip=2')).toEqual(['A']);
		expect(await getNames('/Sort=My%20Rating')).toEqual(['B', 'C', 'A']);
	});

	it('uses the saved sort', async () => {
		installationRepo.updateCatalogs({
			addonKey,
			catalogs: [{ ...customCatalog, sort: SortOption.TITLE }],
		});
		mockActivities();
		mockIndex();
		mockItems(items);

		expect(await getNames()).toEqual(['A', 'B', 'C']);
	});

	it('reads at most four pages', async () => {
		mockActivities();
		mockIndex();
		['A', 'B', 'C', 'D'].forEach((title, index) =>
			mockItems([createItem(title)], index + 1, 9),
		);

		expect(await getNames()).toEqual(['A', 'B', 'C', 'D']);
	});

	it('separates anime movies from series', async () => {
		mockActivities();
		mockIndex([createList({ media_type: 'anime' })]);
		mockItems([
			createItem('Film', { anime_type: 'movie' }),
			createItem('Show', { anime_type: 'tv' }),
		]);

		const metas = await getMetas('', 'anime');

		expect(metas.map(({ type }: { type: string }) => type)).toEqual([
			'movie',
			'series',
		]);
		expect(metas[0].links[0].url).toBe('https://simkl.com/anime/10');
	});

	it('downloads only the lists that changed', async () => {
		mockActivities('monday');
		mockIndex();
		mockItems([createItem('A')]);
		await getNames();

		store.delete('simkl:activities:1');
		mockActivities('tuesday');
		mockIndex();
		expect(await getNames()).toEqual(['A']);

		store.delete('simkl:activities:1');
		mockActivities('wednesday');
		mockIndex([createList({ updated_at: 'wednesday' })]);
		mockItems([createItem('B')]);
		expect(await getNames()).toEqual(['B']);
		expect(nock.isDone()).toBe(true);
	});

	it('checks lists of other people again after a day', async () => {
		mockActivities();
		mockIndex();
		mockItems([createItem('A')]);
		await getNames();

		const index = JSON.parse(store.get(indexKey)!);
		store.set(
			indexKey,
			JSON.stringify({ ...index, checkedAt: index.checkedAt - day }),
		);
		mockIndex([createList({ updated_at: 'tuesday' })]);
		mockItems([createItem('B')]);

		expect(await getNames()).toEqual(['B']);
	});

	it.each([
		['auto', day],
		['regular', 7 * day],
	])('keeps %s lists for %i seconds', async (type, ttl) => {
		mockActivities();
		mockIndex([createList({ type })]);
		mockItems([createItem('A')]);
		await getNames();

		expect(redis.set).toHaveBeenCalledWith(listKey, expect.any(String), {
			EX: ttl,
		});
	});

	it('is empty when the list is not available to the user', async () => {
		mockActivities();
		mockIndex([]);

		expect(await getNames()).toEqual([]);
	});

	it.each([
		[404, { error: 'url_failed' }],
		[403, { error: 'private_list' }],
		[200, { error: 'premium_only' }],
	])('is empty and not cached after status %i', async (status, body) => {
		mockActivities();
		mockIndex();
		simklGet('/lists/7').reply(status, body);

		expect(await getNames()).toEqual([]);
		expect(store.has(listKey)).toBe(false);
	});

	it('returns 502 when Simkl fails', async () => {
		mockActivities();
		mockIndex();
		simklGet('/lists/7').reply(500);

		await request(app)
			.get(`/v2/${addonKey}/catalog/movie/simkl-list-7.json`)
			.expect(502);
	});
});

describe('cached lists', () => {
	const setIndexAge = (seconds: number) => {
		const index = JSON.parse(store.get(indexKey)!);
		store.set(
			indexKey,
			JSON.stringify({ ...index, checkedAt: index.checkedAt - seconds }),
		);
	};

	it('shows a newly followed list on the setup page after a minute', async () => {
		mockActivities();
		mockIndex();
		expect(await getLists()).toHaveLength(1);
		expect(await getLists()).toHaveLength(1);

		setIndexAge(60);
		mockIndex([createList(), createList({ id: 8 })]);

		expect(await getLists()).toHaveLength(2);
	});

	it('does not check again for a catalog after a minute', async () => {
		mockActivities();
		mockIndex();
		mockItems([createItem('A')]);
		await getNames();

		setIndexAge(60);

		expect(await getNames()).toEqual(['A']);
	});

	it('checks a free account again after ten minutes', async () => {
		mockActivities();
		mockAccount('free');
		expect(await getNames()).toEqual([]);

		setIndexAge(10 * 60);
		mockIndex();
		mockItems([createItem('A')]);

		expect(await getNames()).toEqual(['A']);
	});

	it('deletes a list that is no longer available', async () => {
		mockActivities();
		mockIndex();
		mockItems([createItem('A')]);
		await getNames();
		expect(store.has(listKey)).toBe(true);

		setIndexAge(60);
		mockIndex([createList({ id: 8 })]);
		await getLists();

		expect(store.has(listKey)).toBe(false);
	});

	it('are deleted with the installation', async () => {
		mockActivities();
		mockIndex();
		mockItems([createItem('A')]);
		await getNames();
		nock(SIMKL_API).post('/oauth2/revoke').query(true).reply(200);

		await request(app).delete(`/api/setup/${addonKey}`).expect(204);

		expect([...store.keys()]).toEqual([]);
	});
});
