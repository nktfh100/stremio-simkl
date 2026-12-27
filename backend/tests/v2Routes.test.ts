import nock from 'nock';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { getDatabase } from '@/db';
import { installationRepo } from '@/db/installationRepo';
import {
	CatalogType,
	SortOption,
	defaultSelectedCatalogs,
} from '@shared/catalogs';

import { app, setupStorage } from './helpers/app';
import {
	SIMKL_API,
	addonKey,
	createInstallation,
	createMovie,
} from './helpers/fixtures';

setupStorage();

const installLink = `stremio://backend.test/v2/${addonKey}/manifest.json`;
const catalogPath = `/v2/${addonKey}/catalog/movie/simkl-completed-movie`;

const mockWatchList = () =>
	nock(SIMKL_API, { reqheaders: { authorization: 'Bearer access-1' } })
		.get('/sync/all-items/movies/completed')
		.query(true);

describe('unknown installations', () => {
	it.each(['short', addonKey])('returns 404 for the key %s', async (key) => {
		const responses = await Promise.all([
			request(app).get(`/v2/${key}/manifest.json`),
			request(app).get(`/v2/${key}/configure`),
			request(app).get(`/v2/${key}/catalog/movie/simkl-completed-movie.json`),
			request(app).get(`/api/setup/${key}`),
			request(app).put(`/api/setup/${key}`).send({}),
			request(app).delete(`/api/setup/${key}`),
		]);

		responses.forEach((response) => {
			expect(response.status).toBe(404);
			expect(response.body).toEqual({ error: 'Not found' });
		});
	});
});

describe('V2 manifest and configure', () => {
	it('returns a configurable manifest without a Simkl request', async () => {
		createInstallation();

		const { body } = await request(app)
			.get(`/v2/${addonKey}/manifest.json`)
			.expect(200);

		expect(body.id).toBe('com.nktfh100.stremiosimkl.demo_user');
		expect(body.behaviorHints).toEqual({
			configurable: true,
			configurationRequired: false,
		});
		expect(body.catalogs.map(({ id }: { id: string }) => id)).toEqual(
			defaultSelectedCatalogs.map(({ catalog }) => catalog),
		);
	});

	it('redirects configure to the frontend with the key', async () => {
		createInstallation();

		const response = await request(app)
			.get(`/v2/${addonKey}/configure`)
			.expect(302);

		expect(response.headers.location).toBe(`http://frontend.test/#${addonKey}`);
	});
});

describe('setup API', () => {
	it('returns the setup without tokens', async () => {
		createInstallation();

		const { body } = await request(app)
			.get(`/api/setup/${addonKey}`)
			.expect(200);

		expect(body).toEqual({
			username: 'Demo User',
			selectedCatalogs: defaultSelectedCatalogs,
			installLink,
		});
	});

	it('cleans and saves catalogs', async () => {
		createInstallation();
		const saved = [
			{ catalog: CatalogType.ANIME_WATCHING, sort: SortOption.TITLE },
		];

		const { body } = await request(app)
			.put(`/api/setup/${addonKey}`)
			.send({ selectedCatalogs: [...saved, { catalog: 'unknown' }] })
			.expect(200);

		expect(body.selectedCatalogs).toEqual(saved);
		expect(installationRepo.getByAddonKey({ addonKey })?.catalogs).toEqual(
			saved,
		);
	});

	it.each([{}, { selectedCatalogs: 'simkl-watching' }, { catalogs: [] }])(
		'keeps the saved catalogs when the request is %j',
		async (body) => {
			const catalogs = [
				{ catalog: CatalogType.ANIME_WATCHING, sort: SortOption.TITLE },
			];
			createInstallation({ catalogs });

			await request(app).put(`/api/setup/${addonKey}`).send(body).expect(400);
			expect(installationRepo.getByAddonKey({ addonKey })?.catalogs).toEqual(
				catalogs,
			);
		},
	);

	it('returns 404 when the installation is removed during a save', async () => {
		createInstallation();
		vi.spyOn(installationRepo, 'updateCatalogs').mockReturnValue(null);

		await request(app)
			.put(`/api/setup/${addonKey}`)
			.send({ selectedCatalogs: [] })
			.expect(404);
	});

	it('returns 500 when storage fails', async () => {
		getDatabase().exec('DROP TABLE installations');

		const { body } = await request(app)
			.get(`/api/setup/${addonKey}`)
			.expect(500);

		expect(body).toEqual({ error: 'Internal Server Error' });
	});
});

describe('DELETE /api/setup', () => {
	const mockRevoke = () =>
		nock(SIMKL_API)
			.post(
				'/oauth2/revoke',
				(body) => body.token === 'refresh-1' && body.client_id === 'v2-client',
			)
			.query(true);

	it('deletes the installation and revokes the Simkl access', async () => {
		createInstallation();
		createInstallation({ addonKey: 'o'.repeat(43), simklAccountId: 2 });
		const revoke = mockRevoke().reply(200);

		await request(app).delete(`/api/setup/${addonKey}`).expect(204);

		expect(revoke.isDone()).toBe(true);
		expect(installationRepo.getByAddonKey({ addonKey })).toBeNull();
		expect(
			installationRepo.getByAccountId({ simklAccountId: 2 }),
		).not.toBeNull();
		await request(app).get(`/v2/${addonKey}/manifest.json`).expect(404);
	});

	it('deletes the installation when Simkl is unavailable', async () => {
		createInstallation();
		mockRevoke().reply(503);

		await request(app).delete(`/api/setup/${addonKey}`).expect(204);
		expect(installationRepo.getByAddonKey({ addonKey })).toBeNull();
	});

	it('returns 500 when storage fails', async () => {
		getDatabase().exec('DROP TABLE installations');

		await request(app).delete(`/api/setup/${addonKey}`).expect(500);
	});
});

describe('V2 catalog', () => {
	it('returns catalog items', async () => {
		createInstallation();
		mockWatchList().reply(200, {
			movies: [createMovie('B'), createMovie('A')],
		});

		const response = await request(app)
			.get(`${catalogPath}/Sort=Title.json`)
			.expect(200);

		expect(
			response.body.metas.map(({ name }: { name: string }) => name),
		).toEqual(['A', 'B']);
	});

	it('treats an empty Simkl response as an empty list', async () => {
		createInstallation();
		mockWatchList().reply(200, 'null', { 'Content-Type': 'application/json' });

		const { body } = await request(app).get(`${catalogPath}.json`).expect(200);

		expect(body).toEqual({ metas: [] });
	});

	it('makes clients check for changes on each request', async () => {
		createInstallation();
		mockWatchList()
			.times(2)
			.reply(200, { movies: [createMovie('A')] });
		mockWatchList().reply(200, { movies: [createMovie('B')] });

		const first = await request(app).get(`${catalogPath}.json`).expect(200);
		const { etag } = first.headers;

		expect(first.headers['cache-control']).toBe('no-cache');
		await request(app)
			.get(`${catalogPath}.json`)
			.set('If-None-Match', etag)
			.expect(304);
		await request(app)
			.get(`${catalogPath}.json`)
			.set('If-None-Match', etag)
			.expect(200);
	});

	it('rejects an unknown media type', async () => {
		createInstallation();

		await request(app)
			.get(`/v2/${addonKey}/catalog/channel/simkl-watching.json`)
			.expect(400);
	});

	it.each([
		[429, 429, 'Simkl rate limit reached'],
		[500, 502, 'Simkl is unavailable'],
	])('maps Simkl status %i to %i', async (simklStatus, status, error) => {
		const installation = createInstallation();
		mockWatchList().reply(simklStatus);

		const { body } = await request(app)
			.get(`${catalogPath}.json`)
			.expect(status);

		expect(body).toEqual({ error });
		expect(installationRepo.getByAddonKey({ addonKey })).toEqual(installation);
	});

	it('returns 502 when Simkl cannot be reached', async () => {
		createInstallation();
		mockWatchList().replyWithError('connection reset');

		await request(app).get(`${catalogPath}.json`).expect(502);
	});

	it('returns 502 and keeps the installation when the refresh token expired', async () => {
		createInstallation({ accessExpiresAt: 0, refreshExpiresAt: 0 });

		await request(app).get(`${catalogPath}.json`).expect(502);
		expect(installationRepo.getByAddonKey({ addonKey })).not.toBeNull();
	});

	it('returns 500 for unexpected errors', async () => {
		getDatabase().exec('DROP TABLE installations');

		await request(app).get(`${catalogPath}.json`).expect(500);
	});
});
