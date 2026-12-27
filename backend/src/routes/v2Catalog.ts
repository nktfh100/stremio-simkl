import axios from 'axios';
import { Express } from 'express';

import {
	SimklUnavailableError,
	withInstallationAccessToken,
} from '@/auth/tokenManager';
import { buildCatalog, getSimklListType, parseCatalogExtra } from '@/catalog';
import { findInstallationOrSend404 } from '@/installation';
import { hashToken, markUserActive } from '@/lib/activeUsers';
import {
	StremioMediaType,
	convertStremioMediaTypeToSimkl,
} from '@/lib/mediaTypes';
import { getWatchList } from '@/watchList';

export default function registerV2CatalogRoute(app: Express) {
	app.get(
		'/v2/:addonKey/catalog/:type/:list/:extra?.json',
		async (req, res, next) => {
			try {
				const installation = findInstallationOrSend404(req, res);
				if (!installation) return;

				const simklMediaType = convertStremioMediaTypeToSimkl(req.params.type);
				if (!simklMediaType) {
					res.status(400).send({ error: 'Invalid list type' });
					return;
				}

				const userHistory = await withInstallationAccessToken(
					installation,
					(token) =>
						getWatchList({
							accountId: installation.simklAccountId,
							token,
							type: simklMediaType,
							status: getSimklListType(req.params.list),
						}),
				);
				const items = await buildCatalog(
					{
						mediaType: req.params.type as StremioMediaType,
						catalogName: req.params.list,
						...parseCatalogExtra(req.params.extra),
						selectedCatalogs: installation.catalogs,
					},
					userHistory,
				);

				markUserActive(hashToken(installation.addonKey));
				res.set('Cache-Control', 'no-cache').send({ metas: items });
			} catch (error) {
				if (error instanceof SimklUnavailableError) {
					req.log.warn({ err: error }, 'Simkl V2 token refresh failed');
					res.status(502).send({ error: 'Simkl is unavailable' });
					return;
				}

				if (axios.isAxiosError(error)) {
					if (error.response?.status === 429) {
						res.status(429).send({ error: 'Simkl rate limit reached' });
						return;
					}

					req.log.warn({ err: error }, 'Simkl V2 request failed');
					res.status(502).send({ error: 'Simkl is unavailable' });
					return;
				}

				next(error);
			}
		},
	);
}
