import { Express } from 'express';

import { buildCatalog, getSimklListType, parseCatalogExtra } from '@/catalog';
import { decryptConfig } from '@/encryption';
import { hashToken, markUserActive } from '@/lib/activeUsers';
import { getConfig } from '@/lib/config';
import {
	StremioMediaType,
	convertStremioMediaTypeToSimkl,
} from '@/lib/mediaTypes';
import { getSimklUserWatchList } from '@/simkl';

export default function registerCatalogRoute(app: Express) {
	app.get(
		'/:config/catalog/:type/:list/:extra?.json',
		async (req, res, next) => {
			try {
				const simklMediaType = convertStremioMediaTypeToSimkl(req.params.type);
				if (!simklMediaType) {
					res.status(400).send({ error: 'Invalid list type' });
					return;
				}

				const config = decryptConfig(req.params.config);
				if (!config.simklToken) {
					res.status(400).send({ error: 'Invalid config' });
					return;
				}

				markUserActive(hashToken(config.simklToken));

				const userHistory = await getSimklUserWatchList(
					config.simklToken,
					simklMediaType,
					getSimklListType(req.params.list),
				);
				if (!userHistory) {
					res.status(500).send({ error: 'Error fetching user history' });
					return;
				}

				const items = await buildCatalog(
					{
						mediaType: req.params.type as StremioMediaType,
						catalogName: req.params.list,
						...parseCatalogExtra(req.params.extra),
						selectedCatalogs: config.selectedCatalogs,
					},
					userHistory,
				);

				if (getConfig().env === 'production') {
					res.set('Cache-Control', `public, max-age=${60 * 5}`);
				}

				res.send({ metas: items });
			} catch (error) {
				next(error);
			}
		},
	);
}
