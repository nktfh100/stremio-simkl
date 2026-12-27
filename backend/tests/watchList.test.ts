import nock from 'nock';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import getClient from '@/cache';
import { SimklMediaType } from '@/lib/mediaTypes';
import { deleteWatchLists, getWatchList } from '@/watchList';

import { SIMKL_API, createMovie } from './helpers/fixtures';

vi.mock('@/cache', () => ({ default: vi.fn() }));

const store = new Map<string, string>();
const redis = {
	get: vi.fn(async (key: string) => store.get(key) ?? null),
	set: vi.fn(async (key: string, value: string, _options: { EX: number }) => {
		store.set(key, value);
	}),
	del: vi.fn(async (keys: string[]) => {
		keys.forEach((key) => store.delete(key));
	}),
};

const activitiesKey = 'simkl:activities:1';
const listKey = 'simkl:list:1:movies:completed';
const history = { movies: [createMovie('A')] };
const newHistory = { movies: [createMovie('B')] };

const mockActivities = (body: object) =>
	nock(SIMKL_API).get('/sync/activities').query(true).reply(200, body);

const mockList = (body: object, path = 'movies/completed') =>
	nock(SIMKL_API).get(`/sync/all-items/${path}`).query(true).reply(200, body);

const getMovies = (accountId = 1) =>
	getWatchList({
		accountId,
		token: 'token',
		type: SimklMediaType.Movie,
		status: 'completed',
	});

beforeEach(() => {
	store.clear();
	vi.mocked(getClient).mockReturnValue(redis as never);
});

describe('getWatchList', () => {
	it('downloads the list once for several pages', async () => {
		mockActivities({ movies: { all: 'monday' } });
		mockList(history);

		expect(await getMovies()).toEqual(history);
		expect(await getMovies()).toEqual(history);
		expect(await getMovies()).toEqual(history);
		expect(redis.set).toHaveBeenCalledWith(activitiesKey, expect.any(String), {
			EX: 60,
		});
		expect(redis.set).toHaveBeenCalledWith(listKey, expect.any(String), {
			EX: 6 * 60 * 60,
		});
	});

	it('keeps the list while Simkl reports no change', async () => {
		mockActivities({ movies: { all: 'monday' } });
		mockList(history);
		await getMovies();

		store.delete(activitiesKey);
		mockActivities({ movies: { all: 'monday' }, anime: { all: 'tuesday' } });

		expect(await getMovies()).toEqual(history);
		expect(nock.isDone()).toBe(true);
	});

	it('downloads the list again after a change', async () => {
		mockActivities({ movies: { all: 'monday' } });
		mockList(history);
		await getMovies();

		store.delete(activitiesKey);
		mockActivities({ movies: { all: 'tuesday' } });
		mockList(newHistory);

		expect(await getMovies()).toEqual(newHistory);
	});

	it('shares requests that run at the same time', async () => {
		mockActivities({ movies: { all: 'monday' }, tv_shows: { all: 'monday' } });
		mockList(history);
		mockList({ shows: [] }, 'shows/watching');

		expect(
			await Promise.all([
				getMovies(),
				getMovies(),
				getWatchList({
					accountId: 1,
					token: 'token',
					type: SimklMediaType.Show,
					status: 'watching',
				}),
			]),
		).toEqual([history, history, { shows: [] }]);
	});

	it('does not share lists between accounts', async () => {
		mockActivities({ movies: { all: 'monday' } });
		mockList(history);
		mockActivities({ movies: { all: 'monday' } });
		mockList(newHistory);

		expect(await getMovies(1)).toEqual(history);
		expect(await getMovies(2)).toEqual(newHistory);
	});

	it('does not trust the cache without an activity time', async () => {
		mockActivities({});
		mockList(history);
		mockList(newHistory);

		expect(await getMovies()).toEqual(history);
		expect(await getMovies()).toEqual(newHistory);
	});

	it('can try again after a failure', async () => {
		nock(SIMKL_API).get('/sync/activities').query(true).reply(500);
		await expect(getMovies()).rejects.toMatchObject({
			response: { status: 500 },
		});

		mockActivities({ movies: { all: 'monday' } });
		mockList(history);
		expect(await getMovies()).toEqual(history);
	});

	it('downloads the list directly without Redis', async () => {
		vi.mocked(getClient).mockReturnValue(undefined);
		mockList(history);

		expect(await getMovies()).toEqual(history);
	});
});

describe('next episode dates', () => {
	it.each([
		['watching', 'yes'],
		['completed', undefined],
	] as const)('requests them for %s: %s', async (status, expected) => {
		vi.mocked(getClient).mockReturnValue(undefined);
		nock(SIMKL_API)
			.get(`/sync/all-items/shows/${status}`)
			.query(
				(query) =>
					query.next_watch_info === expected && query.client_id === 'v2-client',
			)
			.reply(200, { shows: [] });

		expect(
			await getWatchList({
				accountId: 1,
				token: 'token',
				type: SimklMediaType.Show,
				status,
			}),
		).toEqual({ shows: [] });
	});
});

describe('deleteWatchLists', () => {
	it('deletes only the cached data of the account', async () => {
		mockActivities({ movies: { all: 'monday' } });
		mockList(history);
		mockActivities({ movies: { all: 'monday' } });
		mockList(newHistory);
		await getMovies(1);
		await getMovies(2);

		await deleteWatchLists(1);

		expect([...store.keys()]).toEqual([
			'simkl:activities:2',
			'simkl:list:2:movies:completed',
		]);
	});

	it('ignores Redis errors', async () => {
		redis.del.mockRejectedValueOnce(new Error('redis down'));

		await expect(deleteWatchLists(1)).resolves.toBeUndefined();
	});
});
