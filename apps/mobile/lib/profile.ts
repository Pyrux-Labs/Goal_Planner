import { loadProfile, type Profile } from "./agenda";

// One promise per signed-in user so `use()` sees a stable value across renders.
const cache = new Map<string, Promise<Profile>>();

export function profileOf(userId: string): Promise<Profile> {
  let promise = cache.get(userId);
  if (!promise) {
    promise = loadProfile(userId);
    cache.set(userId, promise);
  }
  return promise;
}

export function forgetProfile(userId: string): void {
  cache.delete(userId);
}
