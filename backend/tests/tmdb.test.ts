import nock from 'nock';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import getClient from '@/cache';
import { StremioMediaType } from '@/lib/mediaTypes';
import { getTMDBMeta } from '@/tmdb';

import { TMDB_API, tmdbMovie, tmdbShow } from './helpers/fixtures';

vi.mock('@/cache', () => ({ default: vi.fn() }));

const redis = { get: vi.fn(), set: vi.fn() };

const mockTmdb = (path: string) =>
	nock(TMDB_API, { reqheaders: { authorization: 'Bearer tmdb-key' } }).get(
		`/3/${path}`,
	);

beforeEach(() => {
	vi.mocked(getClient).mockReturnValue(redis as never);
	redis.get.mockReset().mockResolvedValue(null);
	redis.set.mockReset().mockResolvedValue('OK');
});

describe('getTMDBMeta', () => {
	it.each([
		[StremioMediaType.Movie, 'movie', tmdbMovie],
		[StremioMediaType.Series, 'tv', tmdbShow],
		[StremioMediaType.Anime, 'tv', tmdbShow],
	])('fetches, cleans, and caches %s metadata', async (type, path, meta) => {
		mockTmdb(`${path}/5`).reply(200, { ...meta, budget: 100 });

		expect(await getTMDBMeta('5', type)).toEqual(meta);
		expect(redis.set).toHaveBeenCalledWith(
			`tmdb:${path}:5`,
			JSON.stringify(meta),
			{ EX: 30 * 24 * 60 * 60 },
		);
	});

	it.each([[tmdbMovie], [null]])(
		'returns the cached value %j without a request',
		async (cached) => {
			redis.get.mockResolvedValue(JSON.stringify(cached));

			expect(await getTMDBMeta('5', StremioMediaType.Movie)).toEqual(cached);
		},
	);

	it('caches missing items for one day', async () => {
		mockTmdb('movie/5').reply(404);

		expect(await getTMDBMeta('5', StremioMediaType.Movie)).toBeNull();
		expect(redis.set).toHaveBeenCalledWith('tmdb:movie:5', 'null', {
			EX: 24 * 60 * 60,
		});
	});

	it('does not cache server errors', async () => {
		mockTmdb('movie/5').reply(500);

		expect(await getTMDBMeta('5', StremioMediaType.Movie)).toBeNull();
		expect(redis.set).not.toHaveBeenCalled();
	});

	it('works while Redis fails', async () => {
		redis.get.mockRejectedValue(new Error('redis down'));
		redis.set.mockRejectedValue(new Error('redis down'));
		mockTmdb('movie/5').reply(200, tmdbMovie);

		expect(await getTMDBMeta('5', StremioMediaType.Movie)).toEqual(tmdbMovie);
	});

	it('works without Redis', async () => {
		vi.mocked(getClient).mockReturnValue(undefined);
		mockTmdb('movie/5').reply(200, tmdbMovie);

		expect(await getTMDBMeta('5', StremioMediaType.Movie)).toEqual(tmdbMovie);
	});

	it('returns nothing without an id', async () => {
		expect(await getTMDBMeta('', StremioMediaType.Movie)).toBeNull();
	});
});

describe('TMDB rate limit', () => {
	it('starts at most 20 requests per second and 10 at once', async () => {
		vi.resetModules();
		const { getTMDBMeta: getMeta } = await import('@/tmdb');
		const startTimes: number[] = [];
		let active = 0;
		let maxActive = 0;
		nock(TMDB_API)
			.get(/movie/)
			.times(25)
			.reply(200, async () => {
				startTimes.push(Date.now());
				maxActive = Math.max(maxActive, ++active);
				await new Promise((resolve) => setTimeout(resolve, 20));
				active--;
				return tmdbMovie;
			});

		const results = await Promise.all(
			Array.from({ length: 25 }, (_, id) =>
				getMeta(String(id + 1), StremioMediaType.Movie),
			),
		);

		expect(results).toEqual(Array(25).fill(tmdbMovie));
		expect(maxActive).toBeLessThanOrEqual(10);
		expect(startTimes[20] - startTimes[0]).toBeGreaterThan(900);
	});
});
