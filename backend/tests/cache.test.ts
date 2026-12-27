import { createClient } from 'redis';
import { describe, expect, it, vi } from 'vitest';

import getClient, { connectToRedis } from '@/cache';

vi.mock('redis', () => ({ createClient: vi.fn() }));

describe('cache', () => {
	it('exposes the client only while Redis is ready', async () => {
		const client = { isReady: false, on: vi.fn(), connect: vi.fn() };
		vi.mocked(createClient).mockReturnValue(client as never);

		expect(getClient()).toBeUndefined();

		await connectToRedis();
		expect(client.connect).toHaveBeenCalledOnce();
		expect(getClient()).toBeUndefined();

		client.isReady = true;
		expect(getClient()).toBe(client);

		client.on.mock.calls.forEach(([, listener]) =>
			expect(() => listener(new Error('redis down'))).not.toThrow(),
		);
	});

	it('waits longer after each retry, up to ten seconds, and never stops', async () => {
		vi.mocked(createClient).mockReturnValue({
			on: vi.fn(),
			connect: vi.fn(),
		} as never);

		await connectToRedis();

		const socket = vi.mocked(createClient).mock.calls[0][0]?.socket;
		const reconnect = socket?.reconnectStrategy as (retries: number) => number;

		expect(reconnect(1)).toBe(500);
		expect(reconnect(20)).toBe(10000);
		expect(reconnect(10_000)).toBe(10000);
	});
});
