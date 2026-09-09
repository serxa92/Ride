import { useCallback, useEffect, useMemo, useState } from "react";

const CART_KEY = "ride-store-cart-v1";

function sanitizeCart(value) {
  if (!Array.isArray(value)) return [];
  const quantities = new Map();
  value.forEach((item) => {
    const variantId = item?.variantId === undefined || item?.variantId === null ? "" : String(item.variantId);
    const quantity = Math.max(1, Math.floor(Number(item?.quantity)) || 1);
    if (variantId) quantities.set(variantId, (quantities.get(variantId) || 0) + quantity);
  });
  return Array.from(quantities, ([variantId, quantity]) => ({ variantId, quantity }));
}

function initialCart() {
  try {
    return sanitizeCart(JSON.parse(localStorage.getItem(CART_KEY) || "[]"));
  } catch {
    return [];
  }
}

export default function useStoreCart(products) {
  const [cart, setCart] = useState(initialCart);

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart]);

  const variantIndex = useMemo(() => {
    const index = new Map();
    products.forEach((product) => product.variants.forEach((variant) => {
      index.set(variant.id, { product, variant });
    }));
    return index;
  }, [products]);

  const presentedItems = useMemo(() => cart.map((item) => {
    const current = variantIndex.get(item.variantId);
    if (!current) return { ...item, removed: true };
    return { ...item, ...current, removed: false };
  }), [cart, variantIndex]);

  const addItem = useCallback((variant, quantity) => {
    const amount = Math.max(1, Math.floor(Number(quantity)) || 1);
    setCart((current) => {
      const existing = current.find((item) => item.variantId === variant.id);
      const nextQuantity = (existing?.quantity || 0) + amount;
      const bounded = variant.stock === null ? nextQuantity : Math.min(nextQuantity, variant.stock);
      if (existing) return current.map((item) => item.variantId === variant.id ? { ...item, quantity: bounded } : item);
      return [...current, { variantId: variant.id, quantity: bounded }];
    });
  }, []);

  const setQuantity = useCallback((variantId, quantity, stock = null) => {
    const amount = Math.max(0, Math.floor(Number(quantity)) || 0);
    if (!amount) {
      setCart((current) => current.filter((item) => item.variantId !== variantId));
      return;
    }
    const bounded = stock === null ? amount : Math.min(amount, stock);
    setCart((current) => current.map((item) => item.variantId === variantId ? { ...item, quantity: bounded } : item));
  }, []);

  const removeItem = useCallback((variantId) => {
    setCart((current) => current.filter((item) => item.variantId !== variantId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  return { cart, presentedItems, addItem, setQuantity, removeItem, clearCart };
}
