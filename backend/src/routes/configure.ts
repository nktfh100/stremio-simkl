import { Express } from 'express';

import { getConfig } from '@/lib/config';

export default function registerConfigureRoute(app: Express) {
	app.get(['/configure', '/:config/configure'], (_req, res) => {
		res.redirect(getConfig().frontendUrl);
	});
}
