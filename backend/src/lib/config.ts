import dotenv from 'dotenv';

export type Config = {
	simkl: {
		clientId: string;
	};
	simklV2: {
		clientId: string;
		clientSecret: string;
		redirectUri: string;
		appName: string;
	};
	encryption: {
		key: string;
		salt: string;
	};
	redis: {
		enabled: boolean;
		username: string;
		password: string;
		port: number;
		host: string;
	};
	rpdb: {
		enabled: boolean;
		apiKey: string;
	};
	log: {
		level: string;
	};
	env: string;
	port: number;
	tmdbApiKey: string;
	backendHost: string;
	frontendUrl: string;
	metrics: {
		enabled: boolean;
		user: string;
		password: string;
	};
	sqlite: {
		path: string;
	};
};

let config: Config | null = null;

const requiredEnv = (name: string): string => {
	const value = process.env[name];
	if (!value) {
		throw new Error(`${name} is required`);
	}

	return value;
};

export const loadConfig = (): Config => {
	dotenv.config();

	const env = process.env.NODE_ENV || 'development';
	const isProduction = env === 'production';
	const metricsEnabled = process.env.ENABLE_METRICS === 'true';

	return {
		simkl: {
			clientId: process.env.SIMKL_CLIENT_ID || '',
		},
		simklV2: {
			clientId: requiredEnv('SIMKL_V2_CLIENT_ID'),
			clientSecret: requiredEnv('SIMKL_V2_CLIENT_SECRET'),
			redirectUri: requiredEnv('SIMKL_V2_REDIRECT_URI'),
			appName: process.env.SIMKL_V2_APP_NAME || 'stremio-simkl',
		},
		encryption: {
			key: requiredEnv('ENCRYPTION_KEY'),
			salt: requiredEnv('ENCRYPTION_SALT'),
		},
		tmdbApiKey: process.env.TMDB_API_KEY || '',
		redis: {
			enabled: process.env.DISABLE_REDIS !== 'true',
			username: process.env.REDIS_USERNAME || '',
			password: process.env.REDIS_PASSWORD || '',
			port: parseInt(process.env.REDIS_PORT || '6379'),
			host: process.env.REDIS_HOST || '',
		},
		rpdb: {
			enabled: process.env.USE_RPDB === 'true',
			apiKey: process.env.RPDB_API_KEY || '',
		},
		log: {
			level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
		},
		env,
		port: parseInt(process.env.PORT || '43001'),
		backendHost: process.env.BACKEND_HOST || '',
		frontendUrl: process.env.FRONTEND_URL || '',
		metrics: {
			enabled: metricsEnabled,
			user: metricsEnabled ? requiredEnv('METRICS_USER') : '',
			password: metricsEnabled ? requiredEnv('METRICS_PASSWORD') : '',
		},
		sqlite: {
			path: requiredEnv('SQLITE_PATH'),
		},
	};
};

export const getConfig = (): Config => {
	if (config === null) {
		config = loadConfig();
	}

	return config;
};
