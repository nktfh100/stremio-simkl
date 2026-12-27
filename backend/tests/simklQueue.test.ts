import { describe, expect, it } from 'vitest';

import { queueSimklRequest } from '@/lib/simklQueue';

const createRequests = (count: number) =>
	Array.from({ length: count }, (_, id) => {
		const { promise, resolve } = Promise.withResolvers<number>();
		const request = {
			started: false,
			finish: () => resolve(id),
			send: () => {
				request.started = true;
				return promise;
			},
		};
		return request;
	});

const countStarted = (requests: { started: boolean }[]) =>
	requests.filter(({ started }) => started).length;

const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('queueSimklRequest', () => {
	it('runs three requests at a time for each account', async () => {
		const first = createRequests(8);
		const second = createRequests(1);
		const results = Promise.all(
			first.map(({ send }) => queueSimklRequest(1, send)),
		);
		const other = queueSimklRequest(2, second[0].send);
		await settle();

		expect(countStarted(first)).toBe(3);
		expect(countStarted(second)).toBe(1);

		first[0].finish();
		await settle();
		expect(countStarted(first)).toBe(4);

		[...first, ...second].forEach(({ finish }) => finish());
		expect(await results).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
		expect(await other).toBe(0);
	});

	it('continues after a failed request', async () => {
		const failed = queueSimklRequest(1, () =>
			Promise.reject(new Error('simkl down')),
		);

		await expect(failed).rejects.toThrow('simkl down');
		expect(await queueSimklRequest(1, async () => 'ok')).toBe('ok');
	});
});
