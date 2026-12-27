import { afterEach, describe, expect, it, vi } from 'vitest';

import { getConfig, loadConfig } from '@/lib/config';

afterEach(() => {
	vi.unstubAllEnvs();
});

describe('config', () => {
	it('loads once', () => {
		expect(getConfig()).toBe(getConfig());
	});

	it.each([
		'SIMKL_V2_CLIENT_ID',
		'SIMKL_V2_CLIENT_SECRET',
		'SIMKL_V2_REDIRECT_URI',
		'ENCRYPTION_KEY',
		'ENCRYPTION_SALT',
		'SQLITE_PATH',
		'METRICS_USER',
		'METRICS_PASSWORD',
	])('requires %s', (name) => {
		vi.stubEnv(name, '');

		expect(() => loadConfig()).toThrow(`${name} is required`);
	});

	it('does not require metrics credentials while metrics are off', () => {
		vi.stubEnv('ENABLE_METRICS', '');
		vi.stubEnv('METRICS_USER', '');
		vi.stubEnv('METRICS_PASSWORD', '');

		expect(loadConfig().metrics).toEqual({
			enabled: false,
			user: '',
			password: '',
		});
	});

	it('uses defaults for optional values', () => {
		[
			'NODE_ENV',
			'LOG_LEVEL',
			'PORT',
			'SIMKL_CLIENT_ID',
			'SIMKL_V2_APP_NAME',
			'TMDB_API_KEY',
			'RPDB_API_KEY',
			'BACKEND_HOST',
			'FRONTEND_URL',
			'DISABLE_REDIS',
		].forEach((name) => vi.stubEnv(name, ''));

		expect(loadConfig()).toMatchObject({
			env: 'development',
			port: 43001,
			log: { level: 'debug' },
			simkl: { clientId: '' },
			simklV2: { appName: 'stremio-simkl' },
			redis: { enabled: true, port: 6379 },
			tmdbApiKey: '',
		});
	});

	it('logs less in production', () => {
		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('LOG_LEVEL', '');

		expect(loadConfig().log.level).toBe('info');
	});
});
