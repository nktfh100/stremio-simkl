import getClient from '@/cache';

import { getLogger } from './requestContext';

// undefined = nothing cached
export const readCache = async <T>(key: string): Promise<T | undefined> => {
	try {
		const data = await getClient()?.get(key);

		return data ? (JSON.parse(data) as T) : undefined;
	} catch (error) {
		getLogger('cache').error({ err: error, key }, 'Failed to read cache');
		return undefined;
	}
};

export const writeCache = async (
	key: string,
	value: unknown,
	ttl: number,
): Promise<void> => {
	try {
		await getClient()?.set(key, JSON.stringify(value), { EX: ttl });
	} catch (error) {
		getLogger('cache').error({ err: error, key }, 'Failed to write cache');
	}
};

export const deleteCache = async (keys: string[]): Promise<void> => {
	try {
		await getClient()?.del(keys);
	} catch (error) {
		getLogger('cache').error({ err: error, keys }, 'Failed to delete cache');
	}
};
