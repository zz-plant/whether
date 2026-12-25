import type { SourceDataBucket } from "../../lib/report/brief/briefSourceData";

/** The R2 bucket a published week's source files go to, in memory. */
export class MemoryBucket implements SourceDataBucket {
  objects = new Map<string, ArrayBuffer>();
  puts: string[] = [];
  async get(key: string) {
    const body = this.objects.get(key);
    return body ? { arrayBuffer: async () => body } : null;
  }
  async put(key: string, value: ArrayBuffer) {
    this.puts.push(key);
    this.objects.set(key, value);
  }
}
