import { afterEach, beforeEach } from 'vitest';

import { createApp } from '@/app';
import { closeDatabase, initDatabase } from '@/db';
import { initEncryption } from '@/encryption';

export const setupStorage = () => {
	beforeEach(() => {
		initEncryption();
		initDatabase();
	});

	afterEach(() => {
		closeDatabase();
	});
};

export const app = createApp();
