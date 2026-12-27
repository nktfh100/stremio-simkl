import axios from 'axios';
import { NextFunction, Request, Response } from 'express';

import { SimklUnavailableError } from '@/auth/tokenManager';

export const sendSimklError = (
	error: unknown,
	req: Request,
	res: Response,
	next: NextFunction,
) => {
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
};
