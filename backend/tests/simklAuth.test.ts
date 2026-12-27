import nock from 'nock';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	consumeAuthorizationTransaction,
	createAuthorization,
	maxOauthTransactions,
} from '@/auth/simklOAuth';
import { getDatabase } from '@/db';
import { installationRepo } from '@/db/installationRepo';
import { getConfig } from '@/lib/config';
import { defaultSelectedCatalogs } from '@shared/catalogs';

import { app, setupStorage } from './helpers/app';
import {
	SIMKL_API,
	addonKey,
	createInstallation,
	tokenResponse,
} from './helpers/fixtures';

setupStorage();

const identity = { account: { id: 1 }, user: { name: 'Demo User' } };

const startAuthorization = async () => {
	const response = await request(app).get('/auth/simkl/start').expect(302);
	return new URL(response.headers.location);
};

const getState = async () =>
	(await startAuthorization()).searchParams.get('state');

const loginErrorUrl = 'http://frontend.test/?error=login_failed';

const callback = (query: Record<string, unknown>, cookieState = query.state) =>
	request(app)
		.get('/auth/simkl/callback')
		.set('Cookie', `other=1; simkl_oauth_state=${cookieState}`)
		.query(query);

const expectLoginError = async (response: request.Test) => {
	const { headers } = await response.expect(302);
	expect(headers.location).toBe(loginErrorUrl);
};

const mockToken = (body: nock.Body = tokenResponse()) =>
	nock(SIMKL_API).post('/oauth2/token').query(true).reply(200, body);

const mockIdentity = (body: nock.Body = identity) =>
	nock(SIMKL_API).get('/users/settings').query(true).reply(200, body);

afterEach(() => {
	vi.useRealTimers();
});

describe('GET /auth/simkl/start', () => {
	it('redirects to Simkl with PKCE', async () => {
		const url = await startAuthorization();

		expect(url.origin + url.pathname).toBe(
			'https://simkl.com/oauth2/authorize',
		);
		expect(Object.fromEntries(url.searchParams)).toEqual({
			client_id: 'v2-client',
			redirect_uri: 'http://backend.test/auth/simkl/callback',
			response_type: 'code',
			scope: 'media:read',
			state: expect.stringMatching(/^[\w-]{43}$/),
			code_challenge: expect.stringMatching(/^[\w-]{43}$/),
			code_challenge_method: 'S256',
		});
	});
});

describe('state cookie', () => {
	it.each([
		['http://backend.test/auth/simkl/callback', false],
		['https://backend.test/auth/simkl/callback', true],
	])('is limited to the login for %s', async (redirectUri, secure) => {
		const { simklV2 } = getConfig();
		const original = simklV2.redirectUri;
		simklV2.redirectUri = redirectUri;

		const response = await request(app).get('/auth/simkl/start');
		simklV2.redirectUri = original;

		const [cookie] = response.headers['set-cookie'];
		const state = new URL(response.headers.location).searchParams.get('state');
		expect(cookie).toContain(`simkl_oauth_state=${state}; Max-Age=600`);
		expect(cookie).toContain('Path=/auth/simkl');
		expect(cookie).toContain('HttpOnly');
		expect(cookie).toContain('SameSite=Lax');
		expect(cookie.includes('Secure')).toBe(secure);
	});
});

describe('authorization storage', () => {
	it('drops the oldest login when it is full', () => {
		const oldest = createAuthorization().state;
		const others = Array.from(
			{ length: maxOauthTransactions },
			() => createAuthorization().state,
		);

		expect(consumeAuthorizationTransaction(oldest)).toBeNull();
		expect(consumeAuthorizationTransaction(others[0])).not.toBeNull();
		expect(consumeAuthorizationTransaction(others.at(-1))).not.toBeNull();
	});

	it('removes expired logins', () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		const { state } = createAuthorization();
		vi.setSystemTime(Date.now() + 10 * 60 * 1000);
		createAuthorization();

		expect(consumeAuthorizationTransaction(state)).toBeNull();
	});
});

describe('GET /auth/simkl/callback', () => {
	it('creates an installation and redirects with its key', async () => {
		const url = await startAuthorization();
		let form = new URLSearchParams();
		nock(SIMKL_API, { reqheaders: { 'user-agent': /^test-app\// } })
			.post('/oauth2/token', (body) => {
				form = new URLSearchParams(body);
				return true;
			})
			.query({
				client_id: 'v2-client',
				'app-name': 'test-app',
				'app-version': /.+/,
			})
			.reply(200, tokenResponse());
		nock(SIMKL_API, { reqheaders: { authorization: 'Bearer access-2' } })
			.get('/users/settings')
			.query(true)
			.reply(200, identity);

		const response = await callback({
			state: url.searchParams.get('state'),
			code: 'code-1',
		}).expect(302);

		expect(Object.fromEntries(form)).toMatchObject({
			grant_type: 'authorization_code',
			code: 'code-1',
			client_secret: 'v2-secret',
			redirect_uri: 'http://backend.test/auth/simkl/callback',
		});
		expect(
			createHash('sha256')
				.update(form.get('code_verifier') ?? '')
				.digest('base64url'),
		).toBe(url.searchParams.get('code_challenge'));

		const installation = installationRepo.getByAccountId({ simklAccountId: 1 });
		expect(installation).toMatchObject({
			simklUsername: 'Demo User',
			accessToken: 'access-2',
			refreshToken: 'refresh-2',
			catalogs: defaultSelectedCatalogs,
		});
		expect(response.headers.location).toBe(
			`http://frontend.test/#${installation?.addonKey}`,
		);
	});

	it('returns the same key when the account connects again', async () => {
		createInstallation();
		mockToken();
		mockIdentity();

		const response = await callback({ state: await getState(), code: 'code' });

		expect(response.headers.location).toBe(`http://frontend.test/#${addonKey}`);
	});

	it.each([{}, { state: 'unknown' }, { state: ['a', 'b'] }])(
		'rejects the state in %j',
		async (query) => {
			await expectLoginError(callback({ ...query, code: 'code' }));
		},
	);

	it('rejects a login that another browser started', async () => {
		const state = await getState();

		await expectLoginError(callback({ state, code: 'code' }, 'other-state'));
		await expectLoginError(
			request(app).get('/auth/simkl/callback').query({ state, code: 'code' }),
		);
	});

	it('accepts a state only once', async () => {
		const state = await getState();

		await callback({ state, error: 'access_denied' }).expect(302);
		await expectLoginError(callback({ state, code: 'code' }));
	});

	it('rejects a state after ten minutes', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		const state = await getState();
		vi.setSystemTime(Date.now() + 10 * 60 * 1000);

		await expectLoginError(callback({ state, code: 'code' }));
	});

	it('returns to the frontend when the user declines', async () => {
		const response = await callback({
			state: await getState(),
			error: 'access_denied',
		}).expect(302);

		expect(response.headers.location).toBe('http://frontend.test/#');
	});

	it('rejects a response without a code', async () => {
		await expectLoginError(callback({ state: await getState() }));
	});

	it.each([
		['a non-object', 'text'],
		['no access token', tokenResponse({ access_token: undefined })],
		['no lifetime', tokenResponse({ expires_in: undefined })],
		['an expired lifetime', tokenResponse({ expires_in: 0 })],
		['no token type', tokenResponse({ token_type: undefined })],
		['a wrong token type', tokenResponse({ token_type: 'mac' })],
		['a wrong scope', tokenResponse({ scope: 'media:write' })],
		['no refresh token', tokenResponse({ refresh_token: undefined })],
	])('rejects a token response with %s', async (_name, body) => {
		mockToken(body);

		await expectLoginError(callback({ state: await getState(), code: 'code' }));
		expect(installationRepo.getByAccountId({ simklAccountId: 1 })).toBeNull();
	});

	it.each([
		['a non-object', 'text'],
		['no account', { user: identity.user }],
		['a text account id', { ...identity, account: { id: '1' } }],
		['an empty name', { ...identity, user: { name: '' } }],
	])('rejects an identity response with %s', async (_name, body) => {
		mockToken();
		mockIdentity(body);

		await expectLoginError(callback({ state: await getState(), code: 'code' }));
	});

	it('shows a login error when storage fails', async () => {
		const state = await getState();
		mockToken();
		mockIdentity();
		getDatabase().exec('DROP TABLE installations');

		await expectLoginError(callback({ state, code: 'code' }));
	});
});
