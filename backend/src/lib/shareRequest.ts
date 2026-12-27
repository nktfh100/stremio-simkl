const pending = new Map<string, Promise<unknown>>();

export const shareRequest = <T>(
	key: string,
	send: () => Promise<T>,
): Promise<T> => {
	const current = pending.get(key);
	if (current) return current as Promise<T>;

	const request = send().finally(() => pending.delete(key));
	pending.set(key, request);
	return request;
};
