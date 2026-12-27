import { IncomingMessage, ServerResponse } from 'node:http';

import { pinoHttp } from 'pino-http';

import { logger, serializeError } from './logger';

const SILENT_PATHS = ['/health', '/metrics'];

const scrubUrl = (url = '') =>
	url
		.replace(/^\/v2\/[^/?]+/, '/v2/[addon-key]')
		.replace(/^\/api\/setup\/[^/?]+/, '/api/setup/[addon-key]')
		.replace(/^\/[^/?]{32,}/, '/[config]')
		.replace(/([?&](?:code|state)=)[^&]*/g, '$1[redacted]');

const requestSummary = (req: IncomingMessage, res: ServerResponse) =>
	`${req.method} ${scrubUrl(req.url)} ${res.statusCode}`;

export const httpLogger = pinoHttp({
	logger,
	quietReqLogger: true,
	wrapSerializers: false,
	autoLogging: {
		ignore: (req) => SILENT_PATHS.includes((req.url || '').split('?')[0]),
	},
	customLogLevel: (_req, res, err) => {
		if (err || res.statusCode >= 500) return 'error';
		if (res.statusCode >= 400) return 'warn';
		return 'info';
	},
	customSuccessMessage: requestSummary,
	customErrorMessage: requestSummary,
	serializers: {
		req: (req) => ({
			method: req.method,
			url: scrubUrl(req.url),
			userAgent: req.headers['user-agent'],
		}),
		res: (res) => ({ statusCode: res.statusCode }),
		err: serializeError,
	},
});
