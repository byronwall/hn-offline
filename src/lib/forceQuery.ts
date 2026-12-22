import { query } from "@solidjs/router";

type Query<A> = { (arg: A): Promise<unknown>; keyFor: (arg: A) => string };

const isCached = (key: string) => {
  try {
    query.get(key);
    return true;
  } catch {
    return false;
  }
};

// Drop a cached query result so the next call goes to the server. The first
// call after hydration can be answered once from the SSR payload, so use that
// answer up before deleting.
export async function forgetQuery<A>(fn: Query<A>, arg: A) {
  const key = fn.keyFor(arg);
  if (!isCached(key)) {
    await fn(arg);
  }
  query.delete(key);
}
