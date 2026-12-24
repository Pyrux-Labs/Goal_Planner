import type { PushPayload, PushResult, PushSubscriptionRow } from "@/lib/push";

export interface Device extends PushSubscriptionRow {
  user_id: string;
}

/** People being sent to at the same time. A run claims 200 at most, so even with every device timing out (10 s) it ends within the minute. */
const PEOPLE_AT_ONCE = 40;

/**
 * Sends everyone's notifications. Each device is its own queue: one that doesn't answer delays nobody
 * else, and after a failure it is left alone until the next run.
 */
export async function sendToAll(
  devices: readonly Device[],
  payloads: ReadonlyMap<string, readonly PushPayload[]>,
  send: (device: Device, payload: PushPayload) => Promise<PushResult>,
): Promise<{ sent: number; gone: string[] }> {
  let sent = 0;
  const gone: string[] = [];

  async function toDevice(device: Device) {
    for (const payload of payloads.get(device.user_id) ?? []) {
      const result = await send(device, payload);
      if (result === "gone") gone.push(device.id);
      if (result !== "sent") return;
      sent += 1;
    }
  }

  const byPerson = new Map<string, Device[]>();
  for (const device of devices) {
    const own = byPerson.get(device.user_id);
    if (own) own.push(device);
    else byPerson.set(device.user_id, [device]);
  }
  // The lanes share one iterator: each takes the next person when it is done with the previous one.
  const people = byPerson.values();
  await Promise.all(
    Array.from({ length: PEOPLE_AT_ONCE }, async () => {
      for (const own of people) await Promise.all(own.map(toDevice));
    }),
  );
  return { sent, gone };
}
