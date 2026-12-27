import { createClient, RedisClientType } from 'redis';
import { getConfig } from './lib/config';
import { logger } from './lib/logger';

const log = logger.child({ module: 'redis' });

const maxReconnectDelayMs = 10_000;

let client: RedisClientType;

export async function connectToRedis() {
	log.info('Connecting to Redis...');

	const config = getConfig();

	client = createClient({
		username: config.redis.username,
		password: config.redis.password,
		socket: {
			port: config.redis.port,
			host: config.redis.host,
			reconnectStrategy: (retries) =>
				Math.min(retries * 500, maxReconnectDelayMs),
		},
	});

	client.on('error', (error) => log.error({ err: error }, 'REDIS ERROR'));
	client.on('connect', () => log.info('Connected to Redis!'));

	await client.connect();
}

export default function getClient() {
	return client?.isReady ? client : undefined;
}
