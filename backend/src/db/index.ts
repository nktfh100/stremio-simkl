import { DatabaseSync } from 'node:sqlite';

import { getConfig } from '@/lib/config';
import { schema } from './schema';

let database: DatabaseSync | null = null;

export const initDatabase = (): void => {
	if (database !== null) {
		return;
	}

	database = new DatabaseSync(getConfig().sqlite.path);
	database.exec(schema);
};

export const closeDatabase = (): void => {
	database?.close();
	database = null;
};

export const getDatabase = (): DatabaseSync => {
	if (database === null) {
		throw new Error('Database has not been initialized');
	}

	return database;
};
