import PQueue from 'p-queue';

const maxParallelRequests = 3;

const queues = new Map<number, PQueue>();

const getQueue = (accountId: number) => {
	const current = queues.get(accountId);
	if (current) return current;

	const queue = new PQueue({ concurrency: maxParallelRequests });
	queue.addEventListener('idle', () => queues.delete(accountId), {
		once: true,
	});
	queues.set(accountId, queue);
	return queue;
};

export const queueSimklRequest = <T>(
	accountId: number,
	send: () => Promise<T>,
): Promise<T> => getQueue(accountId).add(send);
