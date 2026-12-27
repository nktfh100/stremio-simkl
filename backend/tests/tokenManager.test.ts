import nock from 'nock';
import { describe, expect, it, vi } from 'vitest';

import {
	SimklUnavailableError,
	getValidAccessToken,
	withInstallationAccessToken,
} from '@/auth/tokenManager';
import { getDatabase } from '@/db';
import { installationRepo } from '@/db/installationRepo';
import { getSimklV2UserWatchList } from '@/simkl';
import { SimklMediaType } from '@/lib/mediaTypes';
import { nowSeconds } from '@/utils';

import { setupStorage } from './helpers/app';
import {
	SIMKL_API,
	createInstallation,
	day,
	tokenResponse,
} from './helpers/fixtures';

setupStorage();

const createStaleInstallation = () =>
	createInstallation({ accessExpiresAt: nowSeconds() + day - 10 });

const createExpiredInstallation = () =>
	createInstallation({ accessExpiresAt: nowSeconds() });

const mockRefresh = () =>
	nock(SIMKL_API)
		.post(
			'/oauth2/token',
			(body) =>
				body.grant_type === 'refresh_token' &&
				body.refresh_token === 'refresh-1' &&
				body.client_secret === 'v2-secret',
		)
		.query(true);

const mockWatchList = (token: string) =>
	nock(SIMKL_API, { reqheaders: { authorization: `Bearer ${token}` } })
		.get('/sync/all-items/movies/completed')
		.query(true);

const fetchWatchList = (token: string) =>
	getSimklV2UserWatchList(token, SimklMediaType.Movie, 'completed');

const getStored = () => installationRepo.getByAccountId({ simklAccountId: 1 });

describe('getValidAccessToken', () => {
	it('returns a fresh token without a request', async () => {
		expect(await getValidAccessToken(createInstallation())).toBe('access-1');
	});

	it('refreshes and stores a token that expires within one day', async () => {
		mockRefresh().reply(200, tokenResponse());

		expect(await getValidAccessToken(createStaleInstallation())).toBe(
			'access-2',
		);
		expect(getStored()).toMatchObject({
			accessToken: 'access-2',
			refreshToken: 'refresh-2',
		});
	});

	it('keeps the refresh token when Simkl does not return one', async () => {
		mockRefresh().reply(
			200,
			tokenResponse({ refresh_token: undefined, scope: undefined }),
		);

		await getValidAccessToken(createStaleInstallation());

		expect(getStored()?.refreshToken).toBe('refresh-1');
	});

	it('sends one refresh for parallel requests', async () => {
		const installation = createStaleInstallation();
		mockRefresh().once().reply(200, tokenResponse());

		expect(
			await Promise.all([
				getValidAccessToken(installation),
				getValidAccessToken(installation),
				getValidAccessToken(installation),
			]),
		).toEqual(['access-2', 'access-2', 'access-2']);
	});

	it('uses the stored token when another request refreshed it', async () => {
		const stale = createStaleInstallation();
		createInstallation({ accessToken: 'access-3' });

		expect(await getValidAccessToken(stale)).toBe('access-3');
	});

	it('uses the current token when an early refresh fails', async () => {
		mockRefresh().reply(503);

		expect(await getValidAccessToken(createStaleInstallation())).toBe(
			'access-1',
		);
	});

	it('fails when the refresh token has expired', async () => {
		const installation = createInstallation({
			accessExpiresAt: 0,
			refreshExpiresAt: nowSeconds(),
		});

		await expect(getValidAccessToken(installation)).rejects.toThrow(
			'Simkl refresh token has expired',
		);
	});

	it('fails when the installation was removed', async () => {
		const installation = createExpiredInstallation();
		getDatabase().exec('DELETE FROM installations');

		await expect(getValidAccessToken(installation)).rejects.toThrow(
			SimklUnavailableError,
		);
	});

	it('fails when the installation is removed during the refresh', async () => {
		const installation = createExpiredInstallation();
		mockRefresh().reply(200, () => {
			getDatabase().exec('DELETE FROM installations');
			return tokenResponse();
		});

		await expect(getValidAccessToken(installation)).rejects.toThrow(
			'Installation no longer exists',
		);
	});

	it('keeps the stored tokens when the refresh response is invalid', async () => {
		const installation = createExpiredInstallation();
		mockRefresh().reply(200, {});

		await expect(getValidAccessToken(installation)).rejects.toThrow(
			'Failed to refresh Simkl token',
		);
		expect(getStored()).toEqual(installation);
	});

	it('stops calling Simkl after the user removes the access', async () => {
		mockRefresh().once().reply(400, { error: 'invalid_grant' });
		const installation = createExpiredInstallation();

		await expect(getValidAccessToken(installation)).rejects.toMatchObject({
			response: { status: 400 },
		});
		await expect(getValidAccessToken(getStored()!)).rejects.toThrow(
			'Simkl refresh token has expired',
		);
		expect(getStored()).toMatchObject({
			addonKey: installation.addonKey,
			catalogs: installation.catalogs,
		});

		expect(await getValidAccessToken(createInstallation())).toBe('access-1');
	});

	it('keeps new tokens when the user reconnects during a failed refresh', async () => {
		const installation = createExpiredInstallation();
		mockRefresh().reply(400, () => {
			createInstallation({ accessToken: 'new', refreshToken: 'new-refresh' });
			return { error: 'invalid_grant' };
		});

		await expect(getValidAccessToken(installation)).rejects.toThrow();
		expect(await getValidAccessToken(getStored()!)).toBe('new');
	});

	it('can refresh again after a failure', async () => {
		const installation = createExpiredInstallation();
		mockRefresh().reply(503);
		await expect(getValidAccessToken(installation)).rejects.toMatchObject({
			response: { status: 503 },
		});

		mockRefresh().reply(200, tokenResponse());
		expect(await getValidAccessToken(installation)).toBe('access-2');
	});
});

describe('withInstallationAccessToken', () => {
	it('refreshes once and retries after an expired-token error', async () => {
		mockWatchList('access-1').reply(401, { error: 'token_expired' });
		mockRefresh().reply(200, tokenResponse());
		mockWatchList('access-2').reply(200, { movies: [] });

		expect(
			await withInstallationAccessToken(createInstallation(), fetchWatchList),
		).toEqual({ movies: [] });
	});

	it('retries only once', async () => {
		mockWatchList('access-1').reply(401);
		mockRefresh().reply(200, tokenResponse());
		mockWatchList('access-2').reply(401);
		const send = vi.fn(fetchWatchList);

		await expect(
			withInstallationAccessToken(createInstallation(), send),
		).rejects.toMatchObject({ response: { status: 401 } });
		expect(send).toHaveBeenCalledTimes(2);
	});

	it('uses a token that another request already replaced', async () => {
		const installation = createInstallation();
		createInstallation({ accessToken: 'access-3' });
		mockWatchList('access-1').reply(401);
		mockWatchList('access-3').reply(200, {});

		expect(
			await withInstallationAccessToken(installation, fetchWatchList),
		).toEqual({});
	});

	it.each(['user_token_required', 'USER TOKEN FAILED'])(
		'does not refresh after %s',
		async (error) => {
			mockWatchList('access-1').reply(401, { error });
			const send = vi.fn(fetchWatchList);

			await expect(
				withInstallationAccessToken(createInstallation(), send),
			).rejects.toMatchObject({ response: { status: 401 } });
			expect(send).toHaveBeenCalledOnce();
		},
	);

	it('does not refresh after other errors', async () => {
		mockWatchList('access-1').reply(500);
		const send = vi.fn(fetchWatchList);

		await expect(
			withInstallationAccessToken(createInstallation(), send),
		).rejects.toMatchObject({ response: { status: 500 } });
		expect(send).toHaveBeenCalledOnce();
	});
});
