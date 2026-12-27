import { afterEach, describe, expect, it, vi } from 'vitest';

import { connectToRedis } from '@/cache';
import { getDatabase } from '@/db';
import { getConfig } from '@/lib/config';

vi.mock('@/cache', () => ({ default: vi.fn(), connectToRedis: vi.fn() }));

afterEach(() => {
	vi.resetModules();
});

describe('server', () => {
	it('starts, survives a Redis failure, and closes the database on SIGTERM', async () => {
		getConfig().redis.enabled = true;
		vi.mocked(connectToRedis).mockRejectedValue(new Error('redis down'));
		const onSignal = vi.spyOn(process, 'on');
		const exit = vi
			.spyOn(process, 'exit')
			.mockImplementation(() => undefined as never);

		await import('@/index');

		expect(connectToRedis).toHaveBeenCalledOnce();
		expect(getDatabase()).toBeDefined();

		const shutdown = onSignal.mock.calls.find(
			([signal]) => signal === 'SIGTERM',
		)?.[1] as () => void;
		shutdown();

		await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
		expect(() => getDatabase()).toThrow('Database has not been initialized');
	});
});
