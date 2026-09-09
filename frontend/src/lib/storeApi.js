import axios from "axios";

const BACKEND_URL = (process.env.REACT_APP_BACKEND_URL || "").replace(/\/$/, "");
const STORE_API = `${BACKEND_URL}/api/store`;
const REQUEST_TIMEOUT = 12000;
const PENDING_ORDER_KEY = "ride-store-pending-order-v1";

const firstDefined = (...values) => values.find((value) => value !== undefined && value !== null);
const asArray = (value) => (Array.isArray(value) ? value : []);
const asId = (value) => (value === undefined || value === null ? "" : String(value));

function unwrapList(payload) {
  if (Array.isArray(payload)) return payload;
  const candidates = [
    payload?.products,
    payload?.items,
    payload?.results,
    payload?.catalog,
    payload?.data?.products,
    payload?.data?.items,
    payload?.data?.results,
    payload?.data,
  ];
  return candidates.find(Array.isArray) || [];
}

function normalizeImages(product) {
  const source = firstDefined(product.images, product.media, product.imageUrls, product.image_urls);
  const images = asArray(source)
    .map((image) => (typeof image === "string" ? image : firstDefined(image?.url, image?.src)))
    .filter(Boolean);
  const cover = firstDefined(product.image, product.imageUrl, product.image_url, product.thumbnail);
  return cover && !images.includes(cover) ? [cover, ...images] : images;
}

function normalizeOptionEntries(source) {
  if (!source) return {};
  if (!Array.isArray(source) && typeof source === "object") {
    return Object.fromEntries(
      Object.entries(source)
        .map(([name, value]) => [name, typeof value === "object" ? firstDefined(value?.value, value?.label, value?.name) : value])
        .filter(([name, value]) => name && value !== undefined && value !== null && value !== "")
        .map(([name, value]) => [String(name), String(value)]),
    );
  }

  return Object.fromEntries(
    source
      .map((entry) => {
        if (typeof entry === "string") return null;
        const name = firstDefined(entry?.optionName, entry?.option_name, entry?.name, entry?.option?.name, entry?.option?.label);
        const value = firstDefined(entry?.value, entry?.label, entry?.optionValue, entry?.option_value, entry?.name !== name ? entry?.name : undefined);
        return name && value !== undefined && value !== null ? [String(name), String(value)] : null;
      })
      .filter(Boolean),
  );
}

function normalizeStock(item) {
  const raw = firstDefined(
    item.stock,
    item.stockQuantity,
    item.stock_quantity,
    item.inventoryQuantity,
    item.inventory_quantity,
    item.availableQuantity,
    item.available_quantity,
    item.inventory?.quantity,
  );
  if (raw === undefined || raw === null || raw === "") return null;
  const stock = Number(raw);
  return Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : null;
}

function normalizePrice(item, fallback) {
  const cents = firstDefined(item.priceCents, item.price_cents, item.unitPriceCents, item.unit_price_cents);
  if (cents !== undefined && cents !== null && Number.isFinite(Number(cents))) return Number(cents) / 100;
  const raw = firstDefined(item.price?.amount, item.price, item.unitPrice, item.unit_price, fallback);
  const price = Number(raw);
  return Number.isFinite(price) ? price : 0;
}

function normalizeVariant(variant, product, fallbackOptionName) {
  const id = asId(firstDefined(variant.id, variant.variantId, variant.variant_id, variant.skuId, variant.sku_id));
  if (!id) return null;
  let options = normalizeOptionEntries(firstDefined(
    variant.options,
    variant.optionValues,
    variant.option_values,
    variant.attributes,
    variant.selections,
  ));
  if (!Object.keys(options).length && fallbackOptionName) {
    const label = firstDefined(variant.name, variant.title, variant.label, variant.sku, id);
    options = { [fallbackOptionName]: String(label) };
  }
  const stock = normalizeStock(variant);
  const explicitlyUnavailable = [variant.available, variant.isAvailable, variant.is_available, variant.active, variant.enabled].some(
    (value) => value === false,
  );
  return {
    id,
    options,
    price: normalizePrice(variant, normalizePrice(product)),
    currency: firstDefined(variant.currency, variant.price?.currency, product.currency, product.price?.currency, "EUR"),
    stock,
    available: !explicitlyUnavailable && stock !== 0,
  };
}

function normalizeProduct(product) {
  const id = asId(firstDefined(product.id, product.productId, product.product_id, product.slug));
  const rawVariants = asArray(firstDefined(product.variants, product.skus, product.items));
  const variantsSource = rawVariants.length
    ? rawVariants
    : firstDefined(product.variantId, product.variant_id)
      ? [{ ...product, id: firstDefined(product.variantId, product.variant_id) }]
      : [];
  const needsGenericLabel = variantsSource.length > 1 && variantsSource.every((variant) => (
    !Object.keys(normalizeOptionEntries(firstDefined(
      variant.options,
      variant.optionValues,
      variant.option_values,
      variant.attributes,
      variant.selections,
    ))).length
  ));
  const variants = variantsSource
    .map((variant) => normalizeVariant(variant, product, needsGenericLabel ? "Opción" : null))
    .filter(Boolean);
  const productUnavailable = [product.available, product.isAvailable, product.is_available, product.active, product.enabled].some(
    (value) => value === false,
  );

  return {
    id,
    name: String(firstDefined(product.name, product.title, "Producto")),
    description: String(firstDefined(product.description, product.summary, "")),
    images: normalizeImages(product),
    variants: productUnavailable ? variants.map((variant) => ({ ...variant, available: false })) : variants,
  };
}

export function normalizeCatalog(payload) {
  return unwrapList(payload).map(normalizeProduct).filter((product) => product.id && product.variants.length);
}

function unwrapObject(payload) {
  if (!payload || typeof payload !== "object") return {};
  return payload.data && !Array.isArray(payload.data) ? payload.data : payload;
}

export async function fetchCatalog() {
  const response = await axios.get(`${STORE_API}/products`, { timeout: REQUEST_TIMEOUT });
  return normalizeCatalog(response.data);
}

export function buildOrderPayload(customer, items) {
  return {
    firstName: customer.firstName.trim(),
    lastName: customer.lastName.trim(),
    phone: customer.phone.trim(),
    instagram: customer.instagram.trim(),
    ...(customer.note.trim() ? { note: customer.note.trim() } : {}),
    items: items.map(({ variantId, quantity }) => ({ variantId, quantity })),
  };
}

export async function createOrder(payload, idempotencyKey) {
  const response = await axios.post(`${STORE_API}/orders`, payload, {
    timeout: REQUEST_TIMEOUT,
    headers: { "Idempotency-Key": idempotencyKey },
  });
  const order = unwrapObject(response.data);
  return {
    orderNumber: firstDefined(order.orderNumber, order.order_number, order.number, order.reference, order.id),
  };
}

export function stableFingerprint(value) {
  const sort = (input) => {
    if (Array.isArray(input)) return input.map(sort);
    if (input && typeof input === "object") {
      return Object.keys(input).sort().reduce((result, key) => {
        result[key] = sort(input[key]);
        return result;
      }, {});
    }
    return input;
  };
  return JSON.stringify(sort(value));
}

function secureIdempotencyKey() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function getOrderAttempt(payload, storage = window.localStorage, keyFactory = secureIdempotencyKey) {
  const fingerprint = stableFingerprint(payload);
  try {
    const pending = JSON.parse(storage.getItem(PENDING_ORDER_KEY) || "null");
    if (pending?.fingerprint === fingerprint && pending?.key) return pending;
  } catch {
    // Replace malformed local state with a fresh logical attempt.
  }
  const attempt = { fingerprint, key: keyFactory() };
  storage.setItem(PENDING_ORDER_KEY, JSON.stringify(attempt));
  return attempt;
}

export function clearOrderAttempt(storage = window.localStorage) {
  storage.removeItem(PENDING_ORDER_KEY);
}

export function friendlyStoreError(error, context = "order") {
  const status = error?.response?.status;
  const body = error?.response?.data;
  const signal = `${body?.code || ""} ${body?.detail || ""} ${body?.error || ""} ${body?.message || ""}`.toLowerCase();

  if (error?.code === "ECONNABORTED" || signal.includes("timeout")) {
    return "La solicitud tardó demasiado. Inténtalo de nuevo; no duplicaremos tu pedido.";
  }
  if (!error?.response) {
    return "No hemos podido conectar. Revisa tu conexión e inténtalo de nuevo.";
  }
  if (signal.includes("insufficient") || signal.includes("insuficiente")) {
    return "No queda cantidad suficiente de uno de los artículos. Revisa el carrito.";
  }
  if (signal.includes("stock") || signal.includes("out_of_stock") || signal.includes("agotado")) {
    return "Uno de los artículos se ha agotado. Actualiza el catálogo y revisa el carrito.";
  }
  if (status === 409 || signal.includes("duplicate") || signal.includes("duplicado") || signal.includes("idempoten")) {
    return "Este pedido ya se está procesando. Reintenta para recuperar su confirmación sin duplicarlo.";
  }
  if (status === 404 || signal.includes("removed") || signal.includes("unavailable") || signal.includes("no disponible")) {
    return context === "catalog"
      ? "La tienda no está disponible ahora mismo. Inténtalo de nuevo más tarde."
      : "Uno de los artículos ya no está disponible. Actualiza el catálogo y revisa el carrito.";
  }
  if (status === 400 || status === 422 || signal.includes("validation")) {
    return "Revisa tus datos y las cantidades antes de enviar el pedido.";
  }
  return context === "catalog"
    ? "No hemos podido cargar la tienda. Inténtalo de nuevo más tarde."
    : "No hemos podido completar el pedido. Inténtalo de nuevo.";
}
