import { Express } from 'express';

import { revokeSimklTokens } from '@/auth/simklOAuth';
import { withInstallationAccessToken } from '@/auth/tokenManager';
import { deleteCustomLists, getCustomCatalogs } from '@/customLists';
import { installationRepo } from '@/db/installationRepo';
import { Installation } from '@/db/types';
import { findInstallationOrSend404 } from '@/installation';
import { getConfig } from '@/lib/config';
import { sendSimklError } from '@/lib/simklError';
import { validateCatalogs } from '@/utils';
import { deleteWatchLists } from '@/watchList';

const setupResponse = (
	installation: Pick<Installation, 'addonKey' | 'simklUsername' | 'catalogs'>,
) => ({
	username: installation.simklUsername,
	selectedCatalogs: installation.catalogs,
	installLink: `stremio://${getConfig().backendHost}/v2/${installation.addonKey}/manifest.json`,
});

export default function registerSetupRoute(app: Express) {
	app.get('/api/setup/:addonKey', (req, res) => {
		const installation = findInstallationOrSend404(req, res);
		if (!installation) return;

		res.send(setupResponse(installation));
	});

	app.get('/api/setup/:addonKey/lists', async (req, res, next) => {
		try {
			const installation = findInstallationOrSend404(req, res);
			if (!installation) return;

			const customCatalogs = await withInstallationAccessToken(
				installation,
				(token) =>
					getCustomCatalogs({ accountId: installation.simklAccountId, token }),
			);

			res.send({ customCatalogs });
		} catch (error) {
			sendSimklError(error, req, res, next);
		}
	});

	app.put('/api/setup/:addonKey', (req, res) => {
		const installation = findInstallationOrSend404(req, res);
		if (!installation) return;

		if (!Array.isArray(req.body?.selectedCatalogs)) {
			res.status(400).send({ error: 'Invalid catalogs' });
			return;
		}

		const selectedCatalogs = validateCatalogs(req.body.selectedCatalogs);

		const updatedInstallation = installationRepo.updateCatalogs({
			addonKey: installation.addonKey,
			catalogs: selectedCatalogs,
		});
		if (!updatedInstallation) {
			res.status(404).send({ error: 'Not found' });
			return;
		}

		res.send(setupResponse(updatedInstallation));
	});

	app.delete('/api/setup/:addonKey', async (req, res, next) => {
		try {
			const installation = findInstallationOrSend404(req, res);
			if (!installation) return;

			installationRepo.delete({ addonKey: installation.addonKey });
			await deleteWatchLists(installation.simklAccountId);
			await deleteCustomLists(installation.simklAccountId);
			await revokeSimklTokens(installation.refreshToken).catch((error) =>
				req.log.warn({ err: error }, 'Failed to revoke Simkl access'),
			);

			res.status(204).send();
		} catch (error) {
			next(error);
		}
	});
}
