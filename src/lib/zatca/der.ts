/** Just enough ASN.1 DER to build a CSR and read a certificate's signature. */

function length(n: number): Buffer {
  if (n < 0x80) return Buffer.from([n]);
  const bytes: number[] = [];
  for (let v = n; v > 0; v = Math.floor(v / 256)) bytes.unshift(v & 0xff);
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

export function tlv(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), length(content.length), content]);
}

export const seq = (...items: Buffer[]) => tlv(0x30, Buffer.concat(items));
export const set = (...items: Buffer[]) => tlv(0x31, Buffer.concat(items));
export const int = (n: number) => tlv(0x02, Buffer.from([n]));
export const octets = (b: Buffer) => tlv(0x04, b);
export const bits = (b: Buffer) => tlv(0x03, Buffer.concat([Buffer.from([0]), b]));
export const utf8 = (s: string) => tlv(0x0c, Buffer.from(s, "utf8"));
export const printable = (s: string) => tlv(0x13, Buffer.from(s, "ascii"));
export const bool = (v: boolean) => tlv(0x01, Buffer.from([v ? 0xff : 0]));
/** Context-specific, constructed: [n] */
export const ctx = (n: number, content: Buffer) => tlv(0xa0 | n, content);

export function oid(dotted: string): Buffer {
  const parts = dotted.split(".").map(Number);
  const out: number[] = [parts[0] * 40 + parts[1]];
  for (const p of parts.slice(2)) {
    const chunk: number[] = [];
    let v = p;
    do {
      chunk.unshift(v & 0x7f);
      v = Math.floor(v / 128);
    } while (v > 0);
    for (let i = 0; i < chunk.length - 1; i++) chunk[i] |= 0x80;
    out.push(...chunk);
  }
  return tlv(0x06, Buffer.from(out));
}

export interface Node {
  tag: number;
  header: number;
  content: Buffer;
  children?: Node[];
}

/** Reads one DER element (and its children, for constructed types) from the start of `buf`. */
export function parse(buf: Buffer): Node & { size: number } {
  const tag = buf[0];
  let len = buf[1];
  let header = 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[2 + i];
    header = 2 + n;
  }
  const content = buf.subarray(header, header + len);
  const node: Node & { size: number } = { tag, header, content, size: header + len };
  if (tag & 0x20) {
    node.children = [];
    let off = 0;
    while (off < content.length) {
      const child = parse(content.subarray(off));
      node.children.push(child);
      off += child.size;
    }
  }
  return node;
}
