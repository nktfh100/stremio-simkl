import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const resolvePath = (path: string) =>
	fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
	resolve: {
		alias: {
			'@': resolvePath('./src'),
			'@shared': resolvePath('../shared'),
		},
	},
	test: {
		include: ['tests/**/*.test.ts'],
		setupFiles: ['tests/setup.ts'],
		restoreMocks: true,
		env: {
			NODE_ENV: 'test',
			LOG_LEVEL: 'silent',
			SIMKL_CLIENT_ID: 'v1-client',
			SIMKL_V2_CLIENT_ID: 'v2-client',
			SIMKL_V2_CLIENT_SECRET: 'v2-secret',
			SIMKL_V2_REDIRECT_URI: 'http://backend.test/auth/simkl/callback',
			SIMKL_V2_APP_NAME: 'test-app',
			SQLITE_PATH: ':memory:',
			ENCRYPTION_KEY: 'test-key',
			ENCRYPTION_SALT: 'test-salt',
			TMDB_API_KEY: 'tmdb-key',
			RPDB_API_KEY: 'rpdb-key',
			USE_RPDB: 'false',
			DISABLE_REDIS: 'true',
			BACKEND_HOST: 'backend.test',
			FRONTEND_URL: 'http://frontend.test',
			PORT: '0',
			ENABLE_METRICS: 'true',
			METRICS_USER: 'metrics-user',
			METRICS_PASSWORD: 'metrics-password',
		},
		coverage: {
			include: ['src/**/*.ts'],
			exclude: ['src/types.ts', 'src/db/types.ts'],
			thresholds: { statements: 90, branches: 90, functions: 90, lines: 90 },
		},
	},
});
