import cors from 'cors';
import express, { ErrorRequestHandler, RequestHandler } from 'express';
import basicAuth from 'express-basic-auth';

import registerCatalogRoute from '@/routes/catalog';
import registerConfigureRoute from '@/routes/configure';
import registerManifestRoute from '@/routes/manifest';
import registerSetupRoute from '@/routes/setup';
import registerSimklAuthRoutes from '@/routes/simklAuth';
import registerV2CatalogRoute from '@/routes/v2Catalog';
import registerV2ConfigureRoute from '@/routes/v2Configure';
import registerV2ManifestRoute from '@/routes/v2Manifest';

import { getConfig } from './lib/config';
import { httpLogger } from './lib/httpLogger';
import { requestContextMiddleware } from './lib/requestContext';
import { initMetrics, metricsEndpoint, metricsMiddleware } from './metrics';

const noReferrer: RequestHandler = (_req, res, next) => {
	res.set('Referrer-Policy', 'no-referrer');
	next();
};

const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
	const status = error.status || 500;

	if (status >= 500) {
		req.log.error({ err: error }, 'Request failed');
		res.status(500).send({ error: 'Internal Server Error' });
		return;
	}

	req.log.warn({ err: error }, 'Request rejected');
	res.status(status).send({ error: error.message });
};

export const createApp = () => {
	const config = getConfig();
	const app = express();

	app.use(httpLogger);
	app.use(requestContextMiddleware);
	app.use(cors());
	app.use(express.json());
	app.use(['/v2', '/api/setup', '/auth/simkl'], noReferrer);

	if (config.metrics.enabled) {
		initMetrics();
		app.use(metricsMiddleware);
		app.get(
			'/metrics',
			basicAuth({
				users: { [config.metrics.user]: config.metrics.password },
				challenge: true,
				realm: 'metrics',
			}),
			metricsEndpoint,
		);
	}

	app.get('/', (_req, res) => {
		res.redirect(config.frontendUrl);
	});

	app.get('/health', (_req, res) => {
		res.send('OK');
	});

	registerManifestRoute(app);
	registerConfigureRoute(app);
	registerCatalogRoute(app);
	registerSimklAuthRoutes(app);
	registerSetupRoute(app);
	registerV2ManifestRoute(app);
	registerV2ConfigureRoute(app);
	registerV2CatalogRoute(app);

	app.use(errorHandler);

	return app;
};
