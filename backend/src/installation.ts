import { Request, Response } from 'express';

import { isAddonKey } from '@/auth/simklOAuth';
import { installationRepo } from '@/db/installationRepo';

export const findInstallationOrSend404 = (req: Request, res: Response) => {
	const { addonKey } = req.params;
	const installation = isAddonKey(addonKey)
		? installationRepo.getByAddonKey({ addonKey })
		: null;

	if (!installation) {
		res.status(404).send({ error: 'Not found' });
	}

	return installation;
};
