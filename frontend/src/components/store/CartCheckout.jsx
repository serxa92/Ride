import { useMemo, useState } from "react";
import { AlertTriangle, Check, Minus, Plus, RefreshCw, Trash2 } from "lucide-react";
import { buildOrderPayload, clearOrderAttempt, createOrder, friendlyStoreError, getOrderAttempt } from "../../lib/storeApi";
import { formatMoney } from "./ProductDetail";

const EMPTY_CUSTOMER = { firstName: "", lastName: "", phone: "", instagram: "", note: "" };

function variantDescription(variant) {
  const description = Object.entries(variant?.options || {})
    .map(([name, value]) => `${name}: ${value}`)
    .join(" · ");
  return description || "Edición estándar";
}

export default function CartCheckout({ cart, items, setQuantity, removeItem, clearCart, onRefresh }) {
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER);
  const [status, setStatus] = useState({ type: "idle", message: "", orderNumber: null });
  const [submitting, setSubmitting] = useState(false);

  const invalidItems = useMemo(
    () => items.filter((item) => (
      item.removed || !item.variant?.available || (item.variant?.stock !== null && item.quantity > item.variant.stock)
    )),
    [items],
  );
  const subtotal = items.reduce(
    (total, item) => total + (item.removed ? 0 : item.variant.price * item.quantity),
    0,
  );
  const currency = items.find((item) => !item.removed)?.variant.currency || "EUR";

  const updateCustomer = (event) => {
    const { name, value } = event.target;
    setCustomer((current) => ({ ...current, [name]: value }));
    if (status.type === "error") setStatus({ type: "idle", message: "", orderNumber: null });
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!cart.length || invalidItems.length) {
      setStatus({ type: "error", message: "Revisa los artículos no disponibles antes de continuar.", orderNumber: null });
      return;
    }
    if (!customer.firstName.trim() || !customer.lastName.trim() || !customer.phone.trim() || !customer.instagram.trim()) {
      setStatus({ type: "error", message: "Completa todos los datos de contacto obligatorios.", orderNumber: null });
      return;
    }

    const payload = buildOrderPayload(customer, cart);
    const { key } = getOrderAttempt(payload);

    setSubmitting(true);
    setStatus({ type: "idle", message: "", orderNumber: null });
    try {
      const result = await createOrder(payload, key);
      clearOrderAttempt();
      clearCart();
      setCustomer(EMPTY_CUSTOMER);
      setStatus({
        type: "success",
        message: "Pedido recibido. La crew se pondrá en contacto contigo.",
        orderNumber: result.orderNumber || null,
      });
    } catch (error) {
      setStatus({ type: "error", message: friendlyStoreError(error), orderNumber: null });
    } finally {
      setSubmitting(false);
    }
  };

  if (status.type === "success") {
    return (
      <section id="checkout" className="border-t border-ink-700 bg-white text-black" aria-live="polite">
        <div className="max-w-[1600px] mx-auto px-6 md:px-10 py-20 md:py-28">
          <Check size={42} strokeWidth={1.5} />
          <p className="mt-8 font-mono text-[10px] tracking-[0.3em] uppercase">Pedido / Confirmado</p>
          <h2 className="mt-3 font-display text-6xl sm:text-8xl uppercase leading-none tracking-tight">Todo listo</h2>
          <p className="mt-6 max-w-xl text-base md:text-lg">{status.message}</p>
          {status.orderNumber && (
            <p className="mt-6 border-y border-black/30 py-4 font-mono text-sm uppercase tracking-[0.2em]">
              Pedido: {status.orderNumber}
            </p>
          )}
          <a href="/#merch" className="mt-8 inline-flex border border-black px-6 py-4 font-mono text-xs uppercase tracking-[0.2em] hover:bg-black hover:text-white transition-colors">
            Volver a Ride N&apos; Nice
          </a>
        </div>
      </section>
    );
  }

  return (
    <section id="carrito" className="border-t border-ink-700 bg-black" aria-labelledby="cart-title">
      <div className="max-w-[1600px] mx-auto px-6 md:px-10 py-20 md:py-28">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-ink-700 pb-6">
          <div>
            <p className="font-mono text-[10px] tracking-[0.3em] uppercase text-ink-300">§ 02 / Tu selección</p>
            <h2 id="cart-title" className="mt-3 font-display text-6xl sm:text-8xl uppercase leading-none tracking-tight">Carrito</h2>
          </div>
          <button type="button" onClick={onRefresh} className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-300 hover:text-white">
            <RefreshCw size={14} /> Actualizar disponibilidad
          </button>
        </div>

        {!cart.length ? (
          <div className="py-16 border-b border-ink-700">
            <p className="font-display text-3xl uppercase">Aún no hay nada aquí</p>
            <a href="#catalogo" className="inline-block mt-4 font-mono text-xs uppercase tracking-[0.2em] underline underline-offset-4">Ver catálogo</a>
          </div>
        ) : (
          <div className="divide-y divide-ink-700 border-b border-ink-700">
            {items.map((item) => (
              <article key={item.variantId} className={`py-5 grid grid-cols-[72px_1fr] sm:grid-cols-[96px_1fr_auto] gap-4 ${item.removed ? "opacity-60" : ""}`}>
                <div className="aspect-square bg-ink-900 overflow-hidden">
                  {item.product?.images?.[0] && <img src={item.product.images[0]} alt="" className="w-full h-full object-cover" />}
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-2xl uppercase leading-none">{item.product?.name || "Producto retirado"}</h3>
                  {!item.removed && <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-300">{variantDescription(item.variant)}</p>}
                  {item.removed || !item.variant?.available ? (
                    <p className="mt-3 inline-flex items-center gap-2 text-xs text-ink-200"><AlertTriangle size={14} /> Ya no está disponible</p>
                  ) : (
                    <p className="mt-3 font-mono text-xs">{formatMoney(item.variant.price, item.variant.currency)}</p>
                  )}
                </div>
                <div className="col-start-2 sm:col-start-auto flex items-center sm:justify-end gap-2">
                  {!item.removed && (
                    <div className="h-10 flex border border-ink-500">
                      <button type="button" onClick={() => setQuantity(item.variantId, item.quantity - 1, item.variant.stock)} className="w-9 grid place-items-center" aria-label="Reducir cantidad"><Minus size={14} /></button>
                      <span className="w-9 grid place-items-center border-x border-ink-500 font-mono text-xs">{item.quantity}</span>
                      <button type="button" disabled={item.variant.stock !== null && item.quantity >= item.variant.stock} onClick={() => setQuantity(item.variantId, item.quantity + 1, item.variant.stock)} className="w-9 grid place-items-center disabled:opacity-30" aria-label="Aumentar cantidad"><Plus size={14} /></button>
                    </div>
                  )}
                  <button type="button" onClick={() => removeItem(item.variantId)} className="w-10 h-10 grid place-items-center border border-ink-700 hover:bg-white hover:text-black" aria-label="Eliminar artículo"><Trash2 size={15} /></button>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="mt-10 grid lg:grid-cols-12 gap-10 lg:gap-16">
          <div className="lg:col-span-5">
            <p className="font-mono text-[10px] tracking-[0.25em] uppercase text-ink-300">Resumen</p>
            <div className="mt-4 border-y border-ink-700 py-5 flex justify-between items-end">
              <span className="font-display text-3xl uppercase">Total</span>
              <span className="font-display text-4xl">{formatMoney(subtotal, currency)}</span>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-ink-300">Sin pago online. Merchan-Ride validará de nuevo productos, precios y stock al crear el pedido.</p>
          </div>

          <form onSubmit={submit} className="ph-no-capture lg:col-span-7" data-ph-no-capture="true" aria-labelledby="checkout-title">
            <p className="font-mono text-[10px] tracking-[0.25em] uppercase text-ink-300">§ 03 / Datos de contacto</p>
            <h3 id="checkout-title" className="mt-3 font-display text-4xl sm:text-5xl uppercase">Finalizar pedido</h3>
            <div className="mt-7 grid sm:grid-cols-2 gap-x-6 gap-y-6">
              {[
                ["firstName", "Nombre", "given-name", "text"],
                ["lastName", "Apellido", "family-name", "text"],
                ["phone", "Teléfono", "tel", "tel"],
                ["instagram", "Instagram", "off", "text"],
              ].map(([name, label, autoComplete, type]) => (
                <label key={name} className="block font-mono text-[10px] uppercase tracking-[0.2em] text-ink-300">
                  {label}
                  <input
                    required
                    name={name}
                    type={type}
                    value={customer[name]}
                    onChange={updateCustomer}
                    autoComplete={autoComplete}
                    data-ph-no-capture="true"
                    className="ph-no-capture mt-2 w-full bg-transparent border-0 border-b border-ink-500 px-0 py-3 text-base text-white font-body normal-case tracking-normal outline-none focus:border-white"
                  />
                </label>
              ))}
              <label className="sm:col-span-2 block font-mono text-[10px] uppercase tracking-[0.2em] text-ink-300">
                Nota opcional
                <textarea
                  name="note"
                  value={customer.note}
                  onChange={updateCustomer}
                  rows="3"
                  maxLength="600"
                  data-ph-no-capture="true"
                  className="ph-no-capture mt-2 w-full resize-y bg-transparent border border-ink-500 p-3 text-base text-white font-body normal-case tracking-normal outline-none focus:border-white"
                />
              </label>
            </div>

            {status.type === "error" && (
              <div role="alert" className="mt-6 border border-white/40 p-4 flex items-start gap-3 text-sm">
                <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                <span>{status.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !cart.length || invalidItems.length > 0}
              className="mt-7 w-full min-h-14 bg-white text-black px-6 font-display text-2xl uppercase tracking-tight hover:bg-ink-200 disabled:bg-ink-700 disabled:text-ink-500 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? "Enviando pedido…" : "Crear pedido"}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
