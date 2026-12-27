import { createHash, randomBytes } from 'node:crypto';

import axios from 'axios';

import { getConfig } from '@/lib/config';
import {
	SIMKL_TIMEOUT,
	simklApiUrl,
	simklUserAgent,
	simklV2GetRequest,
} from '@/simkl';
import { isRecord, nowSeconds } from '@/utils';

const AUTHORIZE_ENDPOINT = 'https://simkl.com/oauth2/authorize';
const oauthScope = 'media:read';
export const oauthTransactionLifetime = 10 * 60 * 1000;
export const maxOauthTransactions = 10_000;
const refreshTokenLifetime = 180 * 24 * 60 * 60;
const addonKeyPattern = /^[A-Za-z0-9_-]{43}$/;

export type OAuthTransaction = {
	codeVerifier: string;
	expiresAt: number;
};

export type SimklTokens = {
	accessToken: string;
	accessExpiresAt: number;
	refreshToken: string;
	refreshExpiresAt: number;
};

export type SimklIdentity = {
	accountId: number;
	username: string;
};

type TokenResponse = {
	access_token?: unknown;
	refresh_token?: unknown;
	expires_in?: unknown;
	token_type?: unknown;
	scope?: unknown;
};

const transactions = new Map<string, OAuthTransaction>();

const postForm = (path: string, params: Record<string, string>) =>
	axios.post(simklApiUrl(path).toString(), new URLSearchParams(params), {
		timeout: SIMKL_TIMEOUT,
		headers: {
			'Content-Type': 'application/x-www-form-urlencoded',
			'User-Agent': simklUserAgent(),
		},
	});

const createPkceChallenge = (verifier: string) =>
	createHash('sha256').update(verifier).digest('base64url');

const removeOldTransactions = () => {
	const timestamp = Date.now();

	for (const [state, { expiresAt }] of transactions) {
		if (expiresAt > timestamp && transactions.size < maxOauthTransactions) {
			return;
		}

		transactions.delete(state);
	}
};

const parseTokenResponse = (
	data: unknown,
	{ currentRefreshToken = '', requireScope = false },
): SimklTokens => {
	if (!isRecord(data)) {
		throw new Error('Invalid Simkl token response');
	}

	const response = data as TokenResponse;
	if (
		typeof response.access_token !== 'string' ||
		typeof response.expires_in !== 'number' ||
		!Number.isFinite(response.expires_in) ||
		response.expires_in <= 0 ||
		typeof response.token_type !== 'string' ||
		response.token_type.toLowerCase() !== 'bearer'
	) {
		throw new Error('Invalid Simkl token response');
	}

	if (requireScope && response.scope !== oauthScope) {
		throw new Error('Unexpected Simkl token scope');
	}

	const returnedRefreshToken =
		typeof response.refresh_token === 'string'
			? response.refresh_token
			: currentRefreshToken;

	if (!returnedRefreshToken) {
		throw new Error('Invalid Simkl refresh token');
	}

	return {
		accessToken: response.access_token,
		accessExpiresAt: nowSeconds() + response.expires_in,
		refreshToken: returnedRefreshToken,
		refreshExpiresAt: nowSeconds() + refreshTokenLifetime,
	};
};

export const isAddonKey = (value: string): boolean =>
	addonKeyPattern.test(value);

export const generateAddonKey = (): string =>
	randomBytes(32).toString('base64url');

export const createAuthorization = () => {
	removeOldTransactions();

	const config = getConfig().simklV2;
	const state = randomBytes(32).toString('base64url');
	const codeVerifier = randomBytes(32).toString('base64url');
	transactions.set(state, {
		codeVerifier,
		expiresAt: Date.now() + oauthTransactionLifetime,
	});

	const url = new URL(AUTHORIZE_ENDPOINT);
	url.searchParams.set('client_id', config.clientId);
	url.searchParams.set('redirect_uri', config.redirectUri);
	url.searchParams.set('response_type', 'code');
	url.searchParams.set('scope', oauthScope);
	url.searchParams.set('state', state);
	url.searchParams.set('code_challenge', createPkceChallenge(codeVerifier));
	url.searchParams.set('code_challenge_method', 'S256');
	return { state, url: url.toString() };
};

export const consumeAuthorizationTransaction = (
	state: string | undefined,
): OAuthTransaction | null => {
	if (!state) {
		return null;
	}

	const transaction = transactions.get(state);
	transactions.delete(state);
	return transaction && transaction.expiresAt > Date.now() ? transaction : null;
};

export const exchangeAuthorizationCode = async (
	code: string,
	codeVerifier: string,
): Promise<SimklTokens> => {
	const config = getConfig().simklV2;
	const response = await postForm('/oauth2/token', {
		grant_type: 'authorization_code',
		code,
		code_verifier: codeVerifier,
		client_id: config.clientId,
		client_secret: config.clientSecret,
		redirect_uri: config.redirectUri,
	});

	return parseTokenResponse(response.data, { requireScope: true });
};

export const getSimklIdentity = async (
	accessToken: string,
): Promise<SimklIdentity> => {
	const data = await simklV2GetRequest('/users/settings', accessToken);

	if (!isRecord(data)) {
		throw new Error('Invalid Simkl identity response');
	}

	const { account, user } = data;
	if (!isRecord(account) || !isRecord(user)) {
		throw new Error('Invalid Simkl identity response');
	}

	if (
		typeof account.id !== 'number' ||
		!Number.isInteger(account.id) ||
		typeof user.name !== 'string' ||
		!user.name
	) {
		throw new Error('Invalid Simkl identity response');
	}

	return { accountId: account.id, username: user.name };
};

export const refreshSimklTokens = async (
	refreshToken: string,
): Promise<SimklTokens> => {
	const config = getConfig().simklV2;
	const response = await postForm('/oauth2/token', {
		grant_type: 'refresh_token',
		refresh_token: refreshToken,
		client_id: config.clientId,
		client_secret: config.clientSecret,
	});

	return parseTokenResponse(response.data, {
		currentRefreshToken: refreshToken,
	});
};

export const revokeSimklTokens = async (refreshToken: string) => {
	const config = getConfig().simklV2;
	await postForm('/oauth2/revoke', {
		token: refreshToken,
		client_id: config.clientId,
		client_secret: config.clientSecret,
	});
};
