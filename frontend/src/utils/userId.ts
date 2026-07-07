const USER_ID_KEY = 'watermark_local_user_id';

let cachedUserId: string | null = null;

export function getLocalUserId(): string {
  if (cachedUserId) return cachedUserId;

  let userId = localStorage.getItem(USER_ID_KEY);
  if (!userId) {
    userId = crypto.randomUUID();
    localStorage.setItem(USER_ID_KEY, userId);
  }

  cachedUserId = userId;
  return userId;
}
