import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Minus, Plus, ShoppingBag, X } from "lucide-react";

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
  const [imageIndex, setImageIndex] = useState(0);
  const touchStartX = useRef(null);

  useEffect(() => {
    setSelection({});
    setQuantity(1);
    setAdded(false);
    setImageIndex(0);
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

  const images = product.images || [];
  const hasGallery = images.length > 1;
  const activeImage = images[imageIndex];

  const showPreviousImage = () => {
    setImageIndex((current) => (current - 1 + images.length) % images.length);
  };

  const showNextImage = () => {
    setImageIndex((current) => (current + 1) % images.length);
  };

  const handleTouchEnd = (event) => {
    if (!hasGallery || touchStartX.current === null) return;
    const distance = event.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(distance) < 50) return;
    if (distance > 0) showPreviousImage();
    else showNextImage();
  };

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
        <div
          className="relative aspect-square lg:min-h-[620px] lg:aspect-auto bg-black overflow-hidden"
          onTouchStart={(event) => { touchStartX.current = event.touches[0].clientX; }}
          onTouchEnd={handleTouchEnd}
        >
          {activeImage ? (
            <img
              key={activeImage}
              src={activeImage}
              alt={`${product.name} — imagen ${imageIndex + 1} de ${images.length}`}
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="h-full grid place-items-center font-display text-6xl text-ink-700">R'N'N</div>
          )}

          {hasGallery && (
            <>
              <span className="absolute top-4 left-4 bg-black/80 border border-white/30 px-3 py-2 font-mono text-[10px] tracking-[0.2em]" aria-live="polite">
                {String(imageIndex + 1).padStart(2, "0")} / {String(images.length).padStart(2, "0")}
              </span>
              <button
                type="button"
                onClick={showPreviousImage}
                data-cursor="hover"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 bg-black/80 border border-white/30 grid place-items-center hover:bg-white hover:text-black transition-colors"
                aria-label="Ver imagen anterior"
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                onClick={showNextImage}
                data-cursor="hover"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 bg-black/80 border border-white/30 grid place-items-center hover:bg-white hover:text-black transition-colors"
                aria-label="Ver imagen siguiente"
              >
                <ChevronRight size={22} />
              </button>
              <div className="absolute inset-x-0 bottom-0 flex justify-center gap-2 overflow-x-auto bg-gradient-to-t from-black via-black/80 to-transparent px-4 pt-10 pb-4 no-scrollbar">
                {images.map((image, index) => (
                  <button
                    key={image}
                    type="button"
                    onClick={() => setImageIndex(index)}
                    className={`h-14 w-14 sm:h-16 sm:w-16 shrink-0 overflow-hidden border bg-black transition-colors ${index === imageIndex ? "border-white" : "border-white/30 hover:border-white/70"}`}
                    aria-label={`Ver imagen ${index + 1} de ${images.length}`}
                    aria-current={index === imageIndex ? "true" : undefined}
                  >
                    <img src={image} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </>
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
