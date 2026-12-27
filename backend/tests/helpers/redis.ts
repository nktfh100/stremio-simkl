import { vi } from 'vitest';

export const store = new Map<string, string>();

export const redis = {
	get: vi.fn(async (key: string) => store.get(key) ?? null),
	set: vi.fn(async (key: string, value: string, _options: { EX: number }) => {
		store.set(key, value);
	}),
	del: vi.fn(async (keys: string[]) => {
		keys.forEach((key) => store.delete(key));
	}),
	zAdd: vi.fn(async () => 1),
};
