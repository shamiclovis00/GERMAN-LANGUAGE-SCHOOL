import { describe, expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import { uuidv4 } from "@/lib/uuid";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("uuidv4", () => {
  it("uses crypto.randomUUID when the browser has it", () => {
    const c = { randomUUID: () => "11111111-2222-4333-8444-555555555555", getRandomValues: webcrypto.getRandomValues.bind(webcrypto) };
    expect(uuidv4(c as never)).toBe("11111111-2222-4333-8444-555555555555");
  });

  it("falls back to getRandomValues in browsers without randomUUID", () => {
    const c = { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) } as unknown as Crypto;
    const ids = new Set(Array.from({ length: 200 }, () => uuidv4(c)));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(V4);
  });

  it("sets the version and variant bits even for all-0xff bytes", () => {
    const c = { getRandomValues: <T extends ArrayBufferView>(a: T) => (new Uint8Array(a.buffer).fill(0xff), a) } as unknown as Crypto;
    expect(uuidv4(c)).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
  });
});
