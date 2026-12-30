import { getWhetherKv } from "../runtime/kv";
import { selectStoreByBinding } from "../runtime/storeSelection";
import { DurableEventLog, type KvNamespaceLike } from "./eventLog";

type Cursor = string | null;

export type AlertDeliveryEvent = {
  eventId: string;
  sourceVersion: string;
  canonicalTimestampSource: "request-received-at";
  id: string;
  clientId: string;
  alertId: string;
  channel: "slack" | "email" | "webhook";
  deliveredAt: string;
  status: "sent" | "skipped";
  summary: string;
};

/** The alerts that were sent. The changes of conditions themselves are in `postureTransitionEventRepository.ts`. */
interface RegimeAlertRepository {
  appendDelivery(event: AlertDeliveryEvent): Promise<void>;
  listDeliveries(options?: { cursor?: Cursor; limit?: number; clientId?: string }): Promise<{ deliveries: AlertDeliveryEvent[]; nextCursor: Cursor }>;
  backendStatus(): "durable" | "local-fallback";
}

class InMemoryRegimeAlertRepository implements RegimeAlertRepository {
  private readonly deliveriesLog = new DurableEventLog<AlertDeliveryEvent>("regime-alert-delivery", null);

  async appendDelivery(event: AlertDeliveryEvent) {
    await this.deliveriesLog.append(event);
  }

  async listDeliveries(options?: { cursor?: Cursor; limit?: number; clientId?: string }) {
    const res = await this.deliveriesLog.list({
      cursor: options?.cursor,
      limit: options?.limit,
      filter: options?.clientId ? (item) => item.clientId === options.clientId : undefined,
    });
    return { deliveries: res.items, nextCursor: res.nextCursor };
  }

  backendStatus() {
    return "local-fallback" as const;
  }
}

class KvRegimeAlertRepository implements RegimeAlertRepository {
  private readonly deliveriesLog: DurableEventLog<AlertDeliveryEvent>;

  constructor(kv: KvNamespaceLike) {
    this.deliveriesLog = new DurableEventLog("regime-alert-delivery", kv);
  }

  async appendDelivery(event: AlertDeliveryEvent) {
    await this.deliveriesLog.append(event);
  }

  async listDeliveries(options?: { cursor?: Cursor; limit?: number; clientId?: string }) {
    const res = await this.deliveriesLog.list({
      cursor: options?.cursor,
      limit: options?.limit,
      filter: options?.clientId ? (item) => item.clientId === options.clientId : undefined,
    });
    return { deliveries: res.items, nextCursor: res.nextCursor };
  }

  backendStatus() {
    return "durable" as const;
  }
}

const repositorySelection = selectStoreByBinding(
  getWhetherKv,
  (kv): RegimeAlertRepository => (kv ? new KvRegimeAlertRepository(kv) : new InMemoryRegimeAlertRepository()),
);

export const getRegimeAlertRepository = (): RegimeAlertRepository => repositorySelection.get();

/** Test hook: an empty in-memory repository, held until the next reset whatever the binding does. */
export const resetRegimeAlertRepository = (): RegimeAlertRepository =>
  repositorySelection.reset(new InMemoryRegimeAlertRepository());
