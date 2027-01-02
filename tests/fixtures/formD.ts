import { deflateRawSync } from "node:zlib";

/** A zip archive of text files, as the SEC and spreadsheet programs write one: deflated parts and a central directory. */
export const zipOf = (files: Record<string, string>): Buffer => {
  const locals: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = Buffer.from(name);
    const data = deflateRawSync(Buffer.from(text));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt16LE(nameBytes.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    directory.push(entry, nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const central = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, central, end]);
};

export type Filing = {
  id: string;
  cik?: string;
  type?: string;
  live?: string;
  industry?: string;
  amendment?: string;
  merger?: string;
  raised?: string;
  primary?: string;
  entity?: string;
  age?: string;
};

const tsv = (rows: string[][]) => `${rows.map((row) => row.join("\t")).join("\r\n")}\r\n`;

/** Filings that count for nothing, so a file has as many notices as a real quarter. */
const FILLER: Filing[] = Array.from({ length: 1_200 }, (_unused, index) => ({ id: `fund-${index}`, industry: "Pooled Investment Fund" }));

/** A quarter's three files, in the columns the SEC documents, in an order no reader may rely on. */
export const formDFiles = (filings: readonly Filing[], filler: readonly Filing[] = FILLER) => {
  const all = [...filler, ...filings];
  return {
    submissions: tsv([
      ["ACCESSIONNUMBER", "FILE_NUM", "FILING_DATE", "SIC_CODE", "SCHEMAVERSION", "SUBMISSIONTYPE", "TESTORLIVE"],
      ...all.map((filing) => [filing.id, "021-1", "12-AUG-2026", "", "X0708", filing.type ?? "D", filing.live ?? "LIVE"]),
    ]),
    offerings: tsv([
      ["ACCESSIONNUMBER", "INDUSTRYGROUPTYPE", "REVENUERANGE", "ISAMENDMENT", "ISBUSINESSCOMBINATIONTRANS", "TOTALOFFERINGAMOUNT", "TOTALAMOUNTSOLD"],
      ...all.map((filing) => [
        filing.id, filing.industry ?? "Other Technology", "No Revenues", filing.amendment ?? "false", filing.merger ?? "false", "Indefinite", filing.raised ?? "2000000",
      ]),
    ]),
    issuers: tsv([
      ["ACCESSIONNUMBER", "IS_PRIMARYISSUER_FLAG", "ISSUER_SEQ_KEY", "CIK", "ENTITYNAME", "ENTITYTYPE", "YEAROFINC_TIMESPAN_CHOICE", "YEAROFINC_VALUE_ENTERED"],
      ...all.map((filing) => [
        filing.id, filing.primary ?? "YES", "1", filing.cik ?? filing.id, "Example, Inc.", filing.entity ?? "Corporation", filing.age ?? "withinFiveYears", "2024",
      ]),
    ]),
  };
};

export const formDZip = (quarter: string, filings: readonly Filing[]) => {
  const files = formDFiles(filings);
  return zipOf({
    [`${quarter}_d/FORMDSUBMISSION.tsv`]: files.submissions,
    [`${quarter}_d/OFFERING.tsv`]: files.offerings,
    [`${quarter}_d/ISSUERS.tsv`]: files.issuers,
  });
};
