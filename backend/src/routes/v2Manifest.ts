import { Express } from 'express';

import generateManifest from '@/generateManifest';
import { findInstallationOrSend404 } from '@/installation';
import { hashToken, markUserActive } from '@/lib/activeUsers';

export default function registerV2ManifestRoute(app: Express) {
	app.get('/v2/:addonKey/manifest.json', (req, res) => {
		const installation = findInstallationOrSend404(req, res);
		if (!installation) return;

		markUserActive(hashToken(installation.addonKey));
		res.send(
			generateManifest(installation.simklUsername, installation.catalogs),
		);
	});
}
