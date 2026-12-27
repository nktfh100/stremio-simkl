import axios from 'axios';

import { SimklHistoryResponse } from '@/types';
import { ADDON_VERSION } from '@shared/version';
import { getConfig } from './lib/config';
import { getLogger } from './lib/requestContext';
import { SimklMediaType } from './lib/mediaTypes';

const SIMKL_API = 'https://api.simkl.com';

export const SIMKL_TIMEOUT = 15000;

export type SimklListStatus =
	| 'watching'
	| 'plantowatch'
	| 'hold'
	| 'completed'
	| 'dropped';

type ActivityGroup = { all?: string };

export type SimklActivities = {
	movies?: ActivityGroup;
	tv_shows?: ActivityGroup;
	anime?: ActivityGroup;
};

const watchListPath = (type: SimklMediaType, status: SimklListStatus) =>
	`sync/all-items/${type}/${status}${status === 'watching' ? '?next_watch_info=yes' : ''}`;

const logSimklError = (url: string, error: any) =>
	getLogger('simkl').error(
		{
			err: error,
			url,
			status: error.response?.status,
			response: error.response?.data,
		},
		'SIMKL API ERROR',
	);

async function simklApiGetRequest(url: string, token?: string) {
	try {
		return await axios.get(`${SIMKL_API}/${url}`, {
			timeout: SIMKL_TIMEOUT,
			headers: {
				'simkl-api-key': getConfig().simkl.clientId,
				Authorization: token ? `Bearer ${token}` : '',
			},
		});
	} catch (error: any) {
		logSimklError(url, error);
		return null;
	}
}

export function simklApiUrl(path: string): URL {
	const config = getConfig().simklV2;
	const url = new URL(path, SIMKL_API);

	url.searchParams.set('client_id', config.clientId);
	url.searchParams.set('app-name', config.appName);
	url.searchParams.set('app-version', ADDON_VERSION);

	return url;
}

export function simklUserAgent(): string {
	const config = getConfig().simklV2;
	return `${config.appName}/${ADDON_VERSION}`;
}

export async function getSimklUserWatchList(
	token: string,
	type: SimklMediaType,
	status: SimklListStatus,
): Promise<SimklHistoryResponse | null> {
	const result = await simklApiGetRequest(watchListPath(type, status), token);

	if (!result) return null;

	return result.data ?? {};
}

export async function simklV2GetRequest(path: string, token: string) {
	const response = await axios.get(simklApiUrl(path).toString(), {
		timeout: SIMKL_TIMEOUT,
		headers: {
			Authorization: `Bearer ${token}`,
			'User-Agent': simklUserAgent(),
		},
	});

	return response.data ?? {};
}

export async function getSimklV2Activities(
	token: string,
): Promise<SimklActivities> {
	return simklV2GetRequest('/sync/activities', token);
}

export async function getSimklV2UserWatchList(
	token: string,
	type: SimklMediaType,
	status: SimklListStatus,
): Promise<SimklHistoryResponse> {
	return simklV2GetRequest(watchListPath(type, status), token);
}

export async function getSimklUsername(token: string) {
	const result = await simklApiGetRequest('users/settings', token);

	if (!result || !result.data.user) return null;

	return result.data.user.name;
}
