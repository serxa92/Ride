import { useEffect, useMemo, useState } from "react";
import { Check, Minus, Plus, ShoppingBag, X } from "lucide-react";

export function formatMoney(amount, currency = "EUR") {
  try {
    return new Intl.NumberFormat("es-ES", { style: "currency", currency }).format(amount);
  } catch {
    return `${Number(amount).toFixed(2)} ${currency}`;
  }
}

function stockLabel(variant) {
  if (!variant?.available || variant?.stock === 0) return "Agotado";
  if (variant.stock === null) return "Disponible";
  if (variant.stock <= 5) return `Solo ${variant.stock} disponibles`;
  return `${variant.stock} disponibles`;
}

export default function ProductDetail({ product, onClose, onAdd }) {
  const [selection, setSelection] = useState({});
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    setSelection({});
    setQuantity(1);
    setAdded(false);
  }, [product.id]);

  const optionGroups = useMemo(() => {
    const groups = new Map();
    product.variants.forEach((variant) => Object.entries(variant.options).forEach(([name, value]) => {
      if (!groups.has(name)) groups.set(name, []);
      if (!groups.get(name).includes(value)) groups.get(name).push(value);
    }));
    return Array.from(groups, ([name, values]) => ({ name, values }));
  }, [product]);

  const selectedVariant = useMemo(() => {
    if (!optionGroups.length) return product.variants[0] || null;
    if (optionGroups.some(({ name }) => !selection[name])) return null;
    return product.variants.find((variant) => optionGroups.every(({ name }) => variant.options[name] === selection[name])) || null;
  }, [optionGroups, product.variants, selection]);

  const optionAvailable = (groupName, value) => product.variants.some((variant) => {
    if (!variant.available) return false;
    return optionGroups.every(({ name }) => {
      if (name === groupName) return variant.options[name] === value;
      return !selection[name] || variant.options[name] === selection[name];
    });
  });

  const maxQuantity = selectedVariant?.stock ?? 99;
  const canAdd = selectedVariant?.available && quantity > 0 && quantity <= maxQuantity;
  const prices = product.variants.map((variant) => variant.price);
  const displayPrice = selectedVariant?.price ?? Math.min(...prices);
  const currency = selectedVariant?.currency ?? product.variants[0]?.currency;

  const add = () => {
    if (!canAdd) return;
    onAdd(selectedVariant, quantity);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1600);
  };

  return (
    <section className="border-y border-ink-700 bg-ink-900" aria-labelledby="selected-product-title">
      <div className="max-w-[1600px] mx-auto grid lg:grid-cols-2">
        <div className="relative aspect-square lg:min-h-[620px] lg:aspect-auto bg-white/5 overflow-hidden">
          {product.images[0] ? (
            <img src={product.images[0]} alt={product.name} className="h-full w-full object-cover" />
          ) : (
            <div className="h-full grid place-items-center font-display text-6xl text-ink-700">R'N'N</div>
          )}
          <button
            type="button"
            onClick={onClose}
            data-cursor="hover"
            className="absolute top-4 right-4 w-11 h-11 bg-black/80 border border-white/30 grid place-items-center hover:bg-white hover:text-black transition-colors"
            aria-label="Cerrar detalle"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 sm:p-10 lg:p-14 flex flex-col justify-center">
          <span className="font-mono text-[10px] tracking-[0.3em] uppercase text-ink-300">Selección / Producto</span>
          <h2 id="selected-product-title" className="mt-4 font-display uppercase text-5xl sm:text-7xl leading-[0.9] tracking-tight">
            {product.name}
          </h2>
          {product.description && <p className="mt-5 text-ink-200 max-w-xl leading-relaxed">{product.description}</p>}
          <p className="mt-6 font-display text-3xl">{formatMoney(displayPrice, currency)}</p>

          <div className="mt-8 space-y-7">
            {optionGroups.map(({ name, values }) => (
              <fieldset key={name}>
                <legend className="font-mono text-[10px] tracking-[0.25em] uppercase text-ink-300 mb-3">{name}</legend>
                <div className="flex flex-wrap gap-2">
                  {values.map((value) => {
                    const available = optionAvailable(name, value);
                    const active = selection[name] === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        disabled={!available}
                        onClick={() => {
                          setSelection((current) => ({ ...current, [name]: value }));
                          setQuantity(1);
                        }}
                        className={`min-h-11 px-4 border font-mono text-xs uppercase tracking-wider transition-colors ${
                          active ? "bg-white text-black border-white" : "border-ink-500 hover:border-white"
                        } disabled:opacity-30 disabled:line-through disabled:cursor-not-allowed`}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="mt-8 flex flex-col sm:flex-row sm:items-end gap-4">
            <div>
              <label htmlFor={`quantity-${product.id}`} className="block font-mono text-[10px] tracking-[0.25em] uppercase text-ink-300 mb-3">Cantidad</label>
              <div className="h-12 flex border border-ink-500">
                <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="w-11 grid place-items-center" aria-label="Restar uno"><Minus size={15} /></button>
                <input
                  id={`quantity-${product.id}`}
                  type="number"
                  min="1"
                  max={maxQuantity}
                  value={quantity}
                  onChange={(event) => setQuantity(Math.min(maxQuantity, Math.max(1, Number(event.target.value) || 1)))}
                  className="ph-no-capture w-12 bg-transparent text-center font-mono text-sm border-x border-ink-500 outline-none"
                  data-ph-no-capture="true"
                  autoComplete="off"
                  inputMode="numeric"
                />
                <button type="button" onClick={() => setQuantity((value) => Math.min(maxQuantity, value + 1))} className="w-11 grid place-items-center" aria-label="Sumar uno"><Plus size={15} /></button>
              </div>
            </div>
            <button
              type="button"
              disabled={!canAdd}
              onClick={add}
              data-cursor="hover"
              className="h-12 flex-1 inline-flex justify-center items-center gap-3 bg-white text-black px-6 font-mono text-xs tracking-[0.2em] uppercase hover:bg-ink-200 disabled:bg-ink-700 disabled:text-ink-500 disabled:cursor-not-allowed transition-colors"
            >
              {added ? <Check size={18} /> : <ShoppingBag size={18} />}
              {added ? "Añadido" : selectedVariant ? "Añadir al carrito" : "Elige una opción"}
            </button>
          </div>
          <p className={`mt-3 font-mono text-[10px] tracking-[0.2em] uppercase ${selectedVariant?.available ? "text-ink-300" : "text-ink-500"}`}>
            {selectedVariant ? stockLabel(selectedVariant) : "Selecciona todas las opciones"}
          </p>
        </div>
      </div>
    </section>
  );
}
