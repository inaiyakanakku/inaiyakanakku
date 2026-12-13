/**
 * Sends a single-field or partial PATCH request to a module record endpoint
 * and returns the updated record payload (`data`), throwing a clear Error on failure.
 */
export async function quickEditRecord<T = any>(
  url: string,
  token: string,
  companyId: string,
  patch: Record<string, any>
): Promise<T> {
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Company-Id': companyId,
    },
    body: JSON.stringify(patch),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      payload?.error?.message ||
      payload?.message ||
      `Failed to save changes (HTTP ${res.status})`;
    throw new Error(message);
  }

  return (payload?.data ?? payload) as T;
}
