import axios, { AxiosError } from 'axios';

import { installationRepo } from '@/db/installationRepo';
import { Installation } from '@/db/types';
import { getLogger } from '@/lib/requestContext';
import { shareRequest } from '@/lib/shareRequest';
import { isRecord, nowSeconds } from '@/utils';
import { refreshSimklTokens } from './simklOAuth';

const proactiveRefreshWindow = 24 * 60 * 60;

export class SimklUnavailableError extends Error {
	name = 'SimklUnavailableError';
}

const getSimklErrorCode = (error: unknown) => {
	if (!axios.isAxiosError(error) || error.response?.status !== 401) {
		return null;
	}

	const data = error.response.data;
	const errorCode = isRecord(data) ? data.error : null;
	if (typeof errorCode !== 'string') {
		return null;
	}

	return errorCode.toLowerCase().replace(/[_\s]/g, '-');
};

const isAccessTokenFresh = (installation: Installation) =>
	installation.accessExpiresAt > nowSeconds() + proactiveRefreshWindow;

const isRevokedGrantError = (error: AxiosError) =>
	isRecord(error.response?.data) &&
	error.response.data.error === 'invalid_grant';

const expireTokens = ({ simklAccountId, refreshToken }: Installation) => {
	const stored = installationRepo.getByAccountId({ simklAccountId });
	if (stored?.refreshToken !== refreshToken) return;

	installationRepo.updateTokens({
		simklAccountId,
		tokens: { ...stored, accessExpiresAt: 0, refreshExpiresAt: 0 },
	});
};

const refreshCurrentInstallation = async (
	installation: Installation,
	rejectedAccessToken?: string,
): Promise<Installation> => {
	const current = installationRepo.getByAccountId({
		simklAccountId: installation.simklAccountId,
	});
	if (current === null) {
		throw new SimklUnavailableError('Installation no longer exists');
	}

	const isUsable = rejectedAccessToken
		? current.accessToken !== rejectedAccessToken
		: isAccessTokenFresh(current);
	if (isUsable) {
		return current;
	}

	if (current.refreshExpiresAt <= nowSeconds()) {
		throw new SimklUnavailableError('Simkl refresh token has expired');
	}

	const tokens = await refreshSimklTokens(current.refreshToken).catch(
		(error) => {
			if (axios.isAxiosError(error)) {
				if (isRevokedGrantError(error)) {
					expireTokens(current);
				}

				throw error;
			}

			throw new SimklUnavailableError('Failed to refresh Simkl token');
		},
	);

	const refreshed = installationRepo.updateTokens({
		simklAccountId: current.simklAccountId,
		tokens,
	});
	if (refreshed === null) {
		throw new SimklUnavailableError('Installation no longer exists');
	}

	return refreshed;
};

const refreshInstallation = (
	installation: Installation,
	rejectedAccessToken?: string,
) =>
	shareRequest(`simkl:refresh:${installation.simklAccountId}`, () =>
		refreshCurrentInstallation(installation, rejectedAccessToken),
	);

export const isExpiredTokenError = (error: unknown): boolean =>
	axios.isAxiosError(error) && error.response?.status === 401;

export const isUserTokenConfigurationError = (error: unknown): boolean => {
	const errorCode = getSimklErrorCode(error);
	return (
		errorCode === 'user-token-required' || errorCode === 'user-token-failed'
	);
};

export const getValidAccessToken = async (
	installation: Installation,
): Promise<string> => {
	if (isAccessTokenFresh(installation)) {
		return installation.accessToken;
	}

	try {
		const refreshed = await refreshInstallation(installation);
		return refreshed.accessToken;
	} catch (error) {
		if (installation.accessExpiresAt <= nowSeconds()) {
			throw error;
		}

		getLogger('tokenManager').warn(
			{ err: error, simklAccountId: installation.simklAccountId },
			'Early token refresh failed, using the current token',
		);
		return installation.accessToken;
	}
};

export const withInstallationAccessToken = async <T>(
	installation: Installation,
	request: (accessToken: string) => Promise<T>,
): Promise<T> => {
	const accessToken = await getValidAccessToken(installation);

	try {
		return await request(accessToken);
	} catch (error) {
		if (isUserTokenConfigurationError(error)) {
			getLogger('tokenManager').warn(
				{ simklAccountId: installation.simklAccountId },
				'Simkl request did not include a usable user token',
			);
			throw error;
		}

		if (!isExpiredTokenError(error)) {
			throw error;
		}
	}

	const refreshed = await refreshInstallation(installation, accessToken);
	return request(refreshed.accessToken);
};
