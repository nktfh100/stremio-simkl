import nock from 'nock';
import request from 'supertest';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { encryptString, initEncryption } from '@/encryption';
import { getConfig } from '@/lib/config';
import { defaultSelectedCatalogs } from '@shared/catalogs';

import { app } from './helpers/app';
import { SIMKL_API, createMovie, createShow } from './helpers/fixtures';
import { createV1Config } from './helpers/v1Config';

const v1Headers = {
	reqheaders: {
		'simkl-api-key': 'v1-client',
		authorization: 'Bearer v1-token',
	},
};

let config: string;

beforeAll(() => {
	initEncryption();
	config = createV1Config('v1-token', defaultSelectedCatalogs);
});

afterEach(() => {
	getConfig().env = 'test';
});

const mockWatchList = () =>
	nock(SIMKL_API, v1Headers).get('/sync/all-items/movies/completed');

const getCatalog = (type = 'movie') =>
	request(app).get(`/${config}/catalog/${type}/simkl-completed-movie.json`);

describe('V1 routes without a database', () => {
	it('returns the public manifest', async () => {
		const { body } = await request(app).get('/manifest.json').expect(200);

		expect(body.id).toBe('com.nktfh100.stremiosimkl');
		expect(body.behaviorHints).toEqual({
			configurable: true,
			configurationRequired: true,
		});
	});

	it('returns the manifest of an existing installation', async () => {
		nock(SIMKL_API, v1Headers)
			.get('/users/settings')
			.reply(200, { user: { name: 'Old User' } });

		const { body } = await request(app)
			.get(`/${config}/manifest.json`)
			.expect(200);

		expect(body.id).toBe('com.nktfh100.stremiosimkl.old_user');
		expect(body.behaviorHints).toEqual({
			configurable: true,
			configurationRequired: false,
		});
	});

	it.each([
		[500, {}],
		[200, {}],
	])(
		'returns a manifest when Simkl replies %i without a user',
		async (status, reply) => {
			nock(SIMKL_API).get('/users/settings').reply(status, reply);

			const { body } = await request(app)
				.get(`/${config}/manifest.json`)
				.expect(200);

			expect(body.id).toBe('com.nktfh100.stremiosimkl.unknown');
		},
	);

	it('rejects an unreadable config', async () => {
		await request(app).get('/bad/manifest.json').expect(400);
		await request(app)
			.get('/bad/catalog/movie/simkl-completed-movie.json')
			.expect(400);
	});

	it('returns 500 for a config with invalid content', async () => {
		const broken = encryptString(
			JSON.stringify({ simklToken: 'token', selectedCatalogs: 5 }),
		);

		await request(app).get(`/${broken}/manifest.json`).expect(500);
		await request(app)
			.get(`/${broken}/catalog/movie/simkl-completed-movie.json`)
			.expect(500);
	});

	it.each(['/configure', '/old-config/configure'])(
		'redirects %s to the frontend',
		async (path) => {
			const response = await request(app).get(path).expect(302);

			expect(response.headers.location).toBe('http://frontend.test');
		},
	);

	it('returns catalog items', async () => {
		mockWatchList().reply(200, { movies: [createMovie('A')] });

		const { body } = await getCatalog().expect(200);

		expect(body.metas).toMatchObject([{ id: 'tt-A', name: 'A' }]);
	});

	it.each([
		['production', 'public, max-age=300'],
		['development', undefined],
	])('sets the cache time in %s', async (env, expected) => {
		getConfig().env = env;
		mockWatchList().reply(200, {});

		const response = await getCatalog().expect(200);

		expect(response.headers['cache-control']).toBe(expected);
	});

	it('sorts a watching list by the next episode date', async () => {
		nock(SIMKL_API, v1Headers)
			.get('/sync/all-items/shows/watching')
			.query({ next_watch_info: 'yes' })
			.reply(200, {
				shows: [
					createShow('A', { next_to_watch_info: { date: '2026-02-01' } }),
					createShow('B', { next_to_watch_info: { date: '2026-01-01' } }),
				],
			});

		const { body } = await request(app)
			.get(
				`/${config}/catalog/series/simkl-watching/Sort=Next%20Episode%20Date.json`,
			)
			.expect(200);

		expect(body.metas).toMatchObject([{ name: 'B' }, { name: 'A' }]);
	});

	it('returns an empty catalog for an empty Simkl response', async () => {
		mockWatchList().reply(200, 'null', { 'Content-Type': 'application/json' });

		const { body } = await getCatalog().expect(200);

		expect(body).toEqual({ metas: [] });
	});

	it('returns 500 when Simkl fails', async () => {
		mockWatchList().reply(500);

		await getCatalog().expect(500);
	});

	it('rejects an unknown media type', async () => {
		await getCatalog('channel').expect(400);
	});
});
