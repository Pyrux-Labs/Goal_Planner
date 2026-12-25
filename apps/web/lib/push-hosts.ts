/** The push services of the browsers there are (github.com/pushpad/known-push-services), without Mozilla's test ones. */
const HOSTS = ["fcm.googleapis.com", "jmt17.google.com", "updates.push.services.mozilla.com"];
const DOMAINS = [".push.apple.com", ".notify.windows.com"];

/** The server POSTs to the endpoint a browser gives it: anything that isn't a push service stays out. */
export function isPushEndpoint(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname, port, username } = new URL(value);
  return protocol === "https:" && !port && !username && (HOSTS.includes(hostname) || DOMAINS.some((d) => hostname.endsWith(d)));
}
