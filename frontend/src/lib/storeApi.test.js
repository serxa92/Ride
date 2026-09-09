import { buildOrderPayload, friendlyStoreError, getOrderAttempt, normalizeCatalog, stableFingerprint } from "./storeApi";

describe("store API adapter", () => {
  test("normalizes flexible options and disables variants with zero stock", () => {
    const products = normalizeCatalog({
      products: [{
        id: "product-1",
        name: "Camiseta",
        imageUrl: "https://example.test/shirt.jpg",
        variants: [
          { id: "variant-1", priceCents: 2500, stock: 2, options: { Acabado: "Negro" } },
          { id: "variant-2", priceCents: 2500, stock: 0, options: { Acabado: "Blanco" } },
        ],
      }],
    });

    expect(products[0].variants[0]).toMatchObject({
      id: "variant-1",
      price: 25,
      stock: 2,
      available: true,
      options: { Acabado: "Negro" },
    });
    expect(products[0].variants[1].available).toBe(false);
  });

  test("order payload contains contact data and variant quantities but no prices", () => {
    const payload = buildOrderPayload(
      { firstName: " Ana ", lastName: " García ", phone: " 600123123 ", instagram: " @ana ", note: " " },
      [{ variantId: "variant-1", quantity: 2, price: 999 }],
    );

    expect(payload).toEqual({
      firstName: "Ana",
      lastName: "García",
      phone: "600123123",
      instagram: "@ana",
      items: [{ variantId: "variant-1", quantity: 2 }],
    });
  });

  test("fingerprint is stable regardless of object key order", () => {
    expect(stableFingerprint({ b: 2, a: { d: 4, c: 3 } }))
      .toBe(stableFingerprint({ a: { c: 3, d: 4 }, b: 2 }));
  });

  test("reuses an idempotency key for the exact same logical payload", () => {
    const values = new Map();
    const storage = {
      getItem: (key) => values.get(key) || null,
      setItem: (key, value) => values.set(key, value),
    };
    let sequence = 0;
    const keyFactory = () => `secure-key-${++sequence}`;

    const first = getOrderAttempt({ items: [{ variantId: "v1", quantity: 1 }] }, storage, keyFactory);
    const retry = getOrderAttempt({ items: [{ quantity: 1, variantId: "v1" }] }, storage, keyFactory);
    const changed = getOrderAttempt({ items: [{ variantId: "v1", quantity: 2 }] }, storage, keyFactory);

    expect(retry.key).toBe(first.key);
    expect(changed.key).not.toBe(first.key);
  });

  test("maps stock errors to a useful non-technical message", () => {
    const error = { response: { status: 409, data: { detail: "Stock insuficiente para uno o más artículos." } } };
    expect(friendlyStoreError(error)).toContain("cantidad suficiente");
  });
});
