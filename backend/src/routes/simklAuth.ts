import { CookieOptions, Express, Request, Response } from 'express';

import {
	consumeAuthorizationTransaction,
	createAuthorization,
	exchangeAuthorizationCode,
	generateAddonKey,
	getSimklIdentity,
	oauthTransactionLifetime,
} from '@/auth/simklOAuth';
import { installationRepo } from '@/db/installationRepo';
import { getConfig } from '@/lib/config';
import { defaultSelectedCatalogs } from '@shared/catalogs';

const stateCookie = 'simkl_oauth_state';

const stateCookieOptions = (): CookieOptions => ({
	httpOnly: true,
	sameSite: 'lax',
	secure: getConfig().simklV2.redirectUri.startsWith('https:'),
	path: '/auth/simkl',
});

const startedInThisBrowser = (req: Request, state: string) =>
	(req.headers.cookie ?? '').split('; ').includes(`${stateCookie}=${state}`);

const redirectToFrontend = (res: Response, fragment = '') =>
	res.redirect(`${getConfig().frontendUrl}/#${fragment}`);

const redirectWithLoginError = (res: Response) =>
	res.redirect(`${getConfig().frontendUrl}/?error=login_failed`);

export default function registerSimklAuthRoutes(app: Express) {
	app.get('/auth/simkl/start', (_req, res) => {
		const { state, url } = createAuthorization();

		res.cookie(stateCookie, state, {
			...stateCookieOptions(),
			maxAge: oauthTransactionLifetime,
		});
		res.redirect(url);
	});

	app.get('/auth/simkl/callback', async (req, res) => {
		try {
			const state = typeof req.query.state === 'string' ? req.query.state : '';
			const transaction = startedInThisBrowser(req, state)
				? consumeAuthorizationTransaction(state)
				: null;

			if (!transaction) {
				req.log.warn('Unknown or expired Simkl V2 authorization');
				redirectWithLoginError(res);
				return;
			}

			res.clearCookie(stateCookie, stateCookieOptions());

			if (req.query.error === 'access_denied') {
				redirectToFrontend(res);
				return;
			}

			const code = typeof req.query.code === 'string' ? req.query.code : '';
			if (!code) {
				req.log.warn('Simkl V2 authorization returned no code');
				redirectWithLoginError(res);
				return;
			}

			const tokens = await exchangeAuthorizationCode(
				code,
				transaction.codeVerifier,
			);
			const identity = await getSimklIdentity(tokens.accessToken);

			const installation = installationRepo.upsert({
				addonKey: generateAddonKey(),
				simklAccountId: identity.accountId,
				simklUsername: identity.username,
				...tokens,
				catalogs: defaultSelectedCatalogs,
			});

			redirectToFrontend(res, installation.addonKey);
		} catch (error) {
			req.log.error({ err: error }, 'Simkl V2 authorization failed');
			redirectWithLoginError(res);
		}
	});
}
