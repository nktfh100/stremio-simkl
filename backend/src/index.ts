import { createApp } from '@/app';
import { connectToRedis } from '@/cache';
import { closeDatabase, initDatabase } from '@/db';
import { initEncryption } from '@/encryption';

// import { publishToCentral } from "stremio-addon-sdk";
import { getConfig } from './lib/config';
import { logger } from './lib/logger';

const config = getConfig();

initEncryption();
initDatabase();

const app = createApp();

if (config.redis.enabled) {
	connectToRedis().catch((error) =>
		logger.error({ err: error }, 'Failed to connect to Redis'),
	);
}

const server = app.listen(config.port, () => {
	logger.info({ port: config.port }, `Server listening on port ${config.port}`);

	// if (process.env.NODE_ENV == "production") {
	// console.log("Publishing to central...");
	// try {
	// 	publishToCentral(
	// 		`https://${process.env.BACKEND_HOST}/manifest.json`
	// 	);
	// } catch (error) {
	// 	console.error("Failed to publish to central", error);
	// }
	// }
});

process.on('SIGTERM', () => {
	logger.info('Shutting down');

	server.closeIdleConnections();
	server.close(() => {
		closeDatabase();
		process.exit(0);
	});
});
