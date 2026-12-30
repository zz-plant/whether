/**
 * Reads the text files inside a zip archive: the spreadsheets `lib/xlsx.ts` takes apart, and the
 * SEC's quarterly Form D files (`lib/marketData/secFormD.ts`). It reads the archive's directory
 * and inflates only the part asked for; nothing in an archive is executed.
 */
import { inflateRawSync } from "node:zlib";

const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;
const ZIP64_MARKER = 0xffffffff;

/** Far above any file read here, so a damaged archive cannot fill the memory it is read in. */
const MAX_PART_BYTES = 64 * 1024 * 1024;

type ZipEntry = { compression: number; compressedSize: number; localHeaderOffset: number };

export const readZipDirectory = (bytes: Buffer): Map<string, ZipEntry> => {
  let end = -1;
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 65_557); offset -= 1) {
    if (bytes.readUInt32LE(offset) === END_OF_CENTRAL_DIRECTORY) {
      end = offset;
      break;
    }
  }
  if (end < 0) {
    throw new Error("Not a zip archive: no end-of-central-directory record.");
  }
  const entryCount = bytes.readUInt16LE(end + 10);
  let offset = bytes.readUInt32LE(end + 16);
  const entries = new Map<string, ZipEntry>();
  for (let index = 0; index < entryCount; index += 1) {
    if (bytes.readUInt32LE(offset) !== CENTRAL_DIRECTORY_ENTRY) {
      throw new Error("Malformed zip central directory.");
    }
    const compression = bytes.readUInt16LE(offset + 10);
    const compressedSize = bytes.readUInt32LE(offset + 20);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const extraLength = bytes.readUInt16LE(offset + 30);
    const commentLength = bytes.readUInt16LE(offset + 32);
    const localHeaderOffset = bytes.readUInt32LE(offset + 42);
    if (compressedSize === ZIP64_MARKER || localHeaderOffset === ZIP64_MARKER) {
      throw new Error("Zip64 archives are not supported.");
    }
    const name = bytes.toString("utf8", offset + 46, offset + 46 + nameLength);
    entries.set(name, { compression, compressedSize, localHeaderOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
};

/** One file from the archive as text, or null where the archive has no such name. */
export const readZipPart = (bytes: Buffer, entries: Map<string, ZipEntry>, name: string): string | null => {
  const entry = entries.get(name);
  if (!entry) {
    return null;
  }
  const header = entry.localHeaderOffset;
  if (bytes.readUInt32LE(header) !== LOCAL_FILE_HEADER) {
    throw new Error(`Malformed local header for ${name}.`);
  }
  const start = header + 30 + bytes.readUInt16LE(header + 26) + bytes.readUInt16LE(header + 28);
  const data = bytes.subarray(start, start + entry.compressedSize);
  if (entry.compression === 0) {
    return data.toString("utf8");
  }
  if (entry.compression === 8) {
    return inflateRawSync(data, { maxOutputLength: MAX_PART_BYTES }).toString("utf8");
  }
  throw new Error(`Unsupported zip compression ${entry.compression} for ${name}.`);
};
