/** ZATCA's QR: TLV records, base64. Tags 1–5 are text; 6–9 are the Phase 2 crypto fields. */
export function tlvQr(fields: { tag: number; value: string | Buffer }[]): string {
  const parts: Buffer[] = [];
  for (const { tag, value } of fields) {
    const v = typeof value === "string" ? Buffer.from(value, "utf8") : value;
    if (v.length > 255) throw new Error(`QR field ${tag} is too long`);
    parts.push(Buffer.from([tag, v.length]), v);
  }
  return Buffer.concat(parts).toString("base64");
}

export function readQr(b64: string): Map<number, Buffer> {
  const buf = Buffer.from(b64, "base64");
  const out = new Map<number, Buffer>();
  for (let i = 0; i < buf.length; ) {
    const tag = buf[i];
    const len = buf[i + 1];
    out.set(tag, buf.subarray(i + 2, i + 2 + len));
    i += 2 + len;
  }
  return out;
}
