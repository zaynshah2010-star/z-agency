import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseStaffForm } from "../src/lib/validation/dashboard";
import { dayBounds, isDay, shiftDay, todayIn } from "../src/lib/takings/day";
import { reportText, summarise, type PaymentRecord } from "../src/lib/takings/report";
import { parsePaymentInput, recordPayment, type TillContext } from "../src/lib/takings/till";
import { hashTillToken, isTillToken, newTillToken } from "../src/lib/takings/token";

const pay = (o: Partial<PaymentRecord>): PaymentRecord => ({
  id: crypto.randomUUID(),
  staff_id: "s1",
  staff_name: "Ahmed",
  service_name: "Skin fade",
  amount: 60,
  method: "card",
  created_at: "2026-12-14T10:00:00Z",
  voided_at: null,
  void_reason: null,
  voided_by: null,
  ...o,
});

describe("Shop days", () => {
  it("uses the shop's own midnight", () => {
    const riyadh = dayBounds("2026-12-14", "Asia/Riyadh");
    assert.equal(riyadh.start.toISOString(), "2026-12-13T21:00:00.000Z");
    assert.equal(riyadh.end.toISOString(), "2026-12-14T21:00:00.000Z");
    const londonSummer = dayBounds("2026-07-01", "Europe/London");
    assert.equal(londonSummer.start.toISOString(), "2026-06-30T23:00:00.000Z");
    assert.equal(todayIn("Asia/Riyadh", new Date("2026-12-14T22:30:00Z")), "2026-12-15");
  });
  it("checks dates", () => {
    assert.equal(isDay("2026-12-14"), true);
    assert.equal(isDay("2026-02-30"), false);
    assert.equal(isDay("tomorrow"), false);
    assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  });
});

describe("The day's totals", () => {
  const rows = [
    pay({}),
    pay({ amount: 50, method: "cash", service_name: "Haircut" }),
    pay({ staff_id: "s2", staff_name: "Bilal", amount: 25, method: "cash", service_name: "Beard" }),
    pay({ amount: 60, voided_at: "2026-12-14T10:05:00Z", void_reason: "Wrong service", voided_by: "owner" }),
  ];
  const s = summarise(rows, new Map([["s1", 40]]));
  it("adds up cash, card and each barber, leaving out cancelled payments", () => {
    assert.equal(s.customers, 3);
    assert.equal(s.total, 135);
    assert.equal(s.cash, 75);
    assert.equal(s.card, 60);
    assert.deepEqual(s.barbers.map((b) => [b.name, b.customers, b.total, b.commission]), [["Ahmed", 2, 110, 44], ["Bilal", 1, 25, null]]);
    assert.equal(s.voids.length, 1);
  });
  it("writes a WhatsApp report that shows cancelled payments", () => {
    const text = reportText(s, { shopName: "Abdullah Barbers", dateLabel: "Mon 14 Dec", country: "SA" });
    assert.match(text, /Total: SAR 135/);
    assert.match(text, /Cash: SAR 75 · Card: SAR 60/);
    assert.match(text, /Ahmed: 2 · SAR 110 \(commission SAR 44\)/);
    assert.match(text, /Cancelled payments: 1/);
    assert.match(text, /Wrong service/);
    assert.match(reportText(s, { shopName: "X", dateLabel: "Y", country: "SA", lang: "ar" }), /الإجمالي: SAR 135/);
    assert.match(reportText(summarise([]), { shopName: "X", dateLabel: "Y", country: "GB" }), /No payments logged today/);
  });
});

describe("The till", () => {
  it("makes unguessable links and stores only a hash", () => {
    const t = newTillToken();
    assert.equal(isTillToken(t), true);
    assert.notEqual(newTillToken(), t);
    assert.match(hashTillToken(t), /^[0-9a-f]{64}$/);
    assert.equal(isTillToken("short"), false);
  });

  it("checks what the tablet sends", () => {
    assert.equal(parsePaymentInput({ method: "card", serviceId: null }).ok, true);
    assert.equal(parsePaymentInput({ method: "bitcoin" }).ok, false);
    assert.equal(parsePaymentInput({ method: "cash", amount: -5 }).ok, false);
    assert.equal(parsePaymentInput({ method: "cash", amount: 12.345 }).ok, false);
    assert.equal(parsePaymentInput({ method: "cash", barberId: "not-a-uuid" }).ok, false);
  });

  const till: TillContext = {
    deviceId: "d1",
    businessId: "b1",
    slug: "abdullah",
    shopName: "Abdullah Barbers",
    country: "SA",
    timeZone: "Asia/Riyadh",
    services: [
      { id: "11111111-1111-4111-8111-111111111111", name: "Skin fade", price: 60, priceFrom: false, names: {}, icon: "fade" },
      { id: "22222222-2222-4222-8222-222222222222", name: "Colour", price: 100, priceFrom: true, names: {}, icon: "color" },
    ],
    barbers: [{ id: "33333333-3333-4333-8333-333333333333", name: "Ahmed", commission: 40 }],
  };
  function fakeDb() {
    const inserted: Record<string, unknown>[] = [];
    const chain = {
      insert(row: Record<string, unknown>) {
        inserted.push(row);
        return { select: () => ({ single: async () => ({ data: { id: "p1" }, error: null }) }) };
      },
      update: () => ({ eq: async () => ({ error: null }) }),
    };
    return { db: { from: () => chain } as never, inserted };
  }

  it("always takes a fixed price from the shop's list, not from the tablet", async () => {
    const { db, inserted } = fakeDb();
    const out = await recordPayment(db, till, { barberId: till.barbers[0]!.id, serviceId: till.services[0]!.id, amount: 1, method: "cash" });
    assert.ok(out.ok);
    assert.equal(inserted[0]!.amount, 60);
    assert.equal(inserted[0]!.staff_name, "Ahmed");
    assert.equal(inserted[0]!.business_id, "b1");
  });
  it("needs an amount for 'from' prices and Other, and not below the starting price", async () => {
    const { db } = fakeDb();
    assert.equal((await recordPayment(db, till, { barberId: null, serviceId: till.services[1]!.id, amount: null, method: "card" })).ok, false);
    assert.equal((await recordPayment(db, till, { barberId: null, serviceId: till.services[1]!.id, amount: 80, method: "card" })).ok, false);
    assert.equal((await recordPayment(db, till, { barberId: null, serviceId: till.services[1]!.id, amount: 120, method: "card" })).ok, true);
    assert.equal((await recordPayment(db, till, { barberId: null, serviceId: null, amount: 35, method: "cash" })).ok, true);
  });
  it("refuses a barber or service from another shop", async () => {
    const { db } = fakeDb();
    assert.equal((await recordPayment(db, till, { barberId: "44444444-4444-4444-8444-444444444444", serviceId: null, amount: 10, method: "cash" })).ok, false);
    assert.equal((await recordPayment(db, till, { barberId: null, serviceId: "55555555-5555-4555-8555-555555555555", amount: 10, method: "cash" })).ok, false);
  });
});

describe("Barber commission", () => {
  const fd = (c: string) => {
    const f = new FormData();
    f.set("name", "Ahmed");
    f.set("commission_percent", c);
    return f;
  };
  it("is optional and a percentage", () => {
    const ok = parseStaffForm(fd("40"));
    assert.ok(ok.ok && ok.value.commission_percent === 40);
    const none = parseStaffForm(fd(""));
    assert.ok(none.ok && none.value.commission_percent === null);
    assert.equal(parseStaffForm(fd("140")).ok, false);
  });
});
