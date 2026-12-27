import { Express } from 'express';

import { findInstallationOrSend404 } from '@/installation';
import { getConfig } from '@/lib/config';

export default function registerV2ConfigureRoute(app: Express) {
	app.get('/v2/:addonKey/configure', (req, res) => {
		if (!findInstallationOrSend404(req, res)) return;

		res.redirect(`${getConfig().frontendUrl}/#${req.params.addonKey}`);
	});
}
