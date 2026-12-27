import { Express } from 'express';

import { decryptConfig } from '@/encryption';
import generateManifest from '@/generateManifest';
import { hashToken, markUserActive } from '@/lib/activeUsers';
import { getSimklUsername } from '@/simkl';
import { defaultSelectedCatalogs } from '@shared/catalogs';

export default function registerManifestRoute(app: Express) {
	app.get('/manifest.json', (_req, res) => {
		res.send(generateManifest('', defaultSelectedCatalogs, false));
	});

	app.get('/:config/manifest.json', async (req, res, next) => {
		try {
			const config = decryptConfig(req.params.config);
			if (!config.simklToken) {
				res.status(400).send('Invalid config');
				return;
			}

			markUserActive(hashToken(config.simklToken));

			const username = await getSimklUsername(config.simklToken);

			req.log.info({ username }, `Generated manifest for ${username}`);

			res.send(generateManifest(username, config.selectedCatalogs));
		} catch (error) {
			next(error);
		}
	});
}
