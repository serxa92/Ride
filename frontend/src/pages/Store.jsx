import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, RefreshCw, ShoppingBag } from "lucide-react";
import Cursor from "../components/site/Cursor";
import CartCheckout from "../components/store/CartCheckout";
import ProductDetail, { formatMoney } from "../components/store/ProductDetail";
import useStoreCart from "../hooks/useStoreCart";
import { fetchCatalog, friendlyStoreError } from "../lib/storeApi";
import { LOGO_URL } from "../lib/data";

function ProductCard({ product, index, onSelect }) {
  const [imageIndex, setImageIndex] = useState(0);
  const availableVariants = product.variants.filter((variant) => variant.available);
  const prices = availableVariants.map((variant) => variant.price).filter(Number.isFinite);
  const price = prices.length ? Math.min(...prices) : null;
  const currency = availableVariants[0]?.currency || product.variants[0]?.currency || "EUR";
  const images = product.images || [];
  const hasGallery = images.length > 1;
  const activeImage = images[imageIndex];

  const showPreviousImage = () => {
    setImageIndex((current) => (current - 1 + images.length) % images.length);
  };

  const showNextImage = () => {
    setImageIndex((current) => (current + 1) % images.length);
  };

  return (
    <article className="group relative text-left border border-ink-700 bg-ink-900 overflow-hidden">
      <div className="relative aspect-[4/5] overflow-hidden bg-white/5">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="absolute inset-0 h-full w-full"
          data-cursor="hover"
          data-testid={`store-product-${product.id}`}
          aria-label={`Ver detalle de ${product.name}`}
        >
          {activeImage ? (
            <img
              key={activeImage}
              src={activeImage}
              alt={`${product.name} — imagen ${imageIndex + 1} de ${images.length}`}
              loading="lazy"
              className="mono-img h-full w-full object-cover group-hover:scale-105 transition-transform duration-[1200ms]"
            />
          ) : (
            <span className="h-full grid place-items-center font-display text-5xl text-ink-700">R&apos;N&apos;N</span>
          )}
        </button>

        <span className="pointer-events-none absolute top-3 left-3 bg-white text-black px-2.5 py-1.5 font-mono text-[9px] tracking-[0.2em]">
          {String(index + 1).padStart(2, "0")}
        </span>

        {hasGallery && (
          <>
            <span className="pointer-events-none absolute top-3 right-3 bg-black/80 border border-white/30 px-2 py-1.5 font-mono text-[9px] tracking-[0.16em]" aria-live="polite">
              {imageIndex + 1} / {images.length}
            </span>
            <button
              type="button"
              onClick={showPreviousImage}
              className="absolute left-2 top-1/2 -translate-y-1/2 h-10 w-10 grid place-items-center border border-white/30 bg-black/80 hover:bg-white hover:text-black transition-colors"
              aria-label={`Imagen anterior de ${product.name}`}
            >
              <ChevronLeft size={19} />
            </button>
            <button
              type="button"
              onClick={showNextImage}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-10 w-10 grid place-items-center border border-white/30 bg-black/80 hover:bg-white hover:text-black transition-colors"
              aria-label={`Imagen siguiente de ${product.name}`}
            >
              <ChevronRight size={19} />
            </button>
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5" aria-label={`Imagen ${imageIndex + 1} de ${images.length}`}>
              {images.map((image, dotIndex) => (
                <button
                  key={image}
                  type="button"
                  onClick={() => setImageIndex(dotIndex)}
                  className={`h-2.5 transition-all ${dotIndex === imageIndex ? "w-6 bg-white" : "w-2.5 bg-white/50 hover:bg-white/80"}`}
                  aria-label={`Ver imagen ${dotIndex + 1} de ${product.name}`}
                  aria-current={dotIndex === imageIndex ? "true" : undefined}
                />
              ))}
            </div>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={() => onSelect(product)}
        className="w-full p-4 sm:p-5 border-t border-ink-700 min-h-32 flex flex-col justify-between text-left"
        data-cursor="hover"
      >
        <span>
          <span className="block font-display text-2xl sm:text-3xl uppercase leading-none tracking-tight">{product.name}</span>
          <span className={`block mt-2 font-mono text-[9px] uppercase tracking-[0.2em] ${availableVariants.length ? "text-ink-300" : "text-ink-500"}`}>
            {availableVariants.length ? `${availableVariants.length} variantes disponibles` : "Agotado"}
          </span>
        </span>
        <span className="mt-5 flex items-end justify-between gap-3">
          <span className="font-display text-xl">{price === null ? "No disponible" : formatMoney(price, currency)}</span>
          <span className="w-9 h-9 border border-white/40 grid place-items-center group-hover:bg-white group-hover:text-black transition-colors"><ArrowRight size={15} /></span>
        </span>
      </button>
    </article>
  );
}

export default function Store() {
  const [products, setProducts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { cart, presentedItems, addItem, setQuantity, removeItem, clearCart } = useStoreCart(products);
  const itemCount = cart.reduce((total, item) => total + item.quantity, 0);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const catalog = await fetchCatalog();
      setProducts(catalog);
      setSelected((current) => catalog.find((product) => product.id === current?.id) || null);
    } catch (requestError) {
      setError(friendlyStoreError(requestError, "catalog"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const selectProduct = (product) => {
    setSelected(product);
    window.setTimeout(() => document.getElementById("detalle-producto")?.scrollIntoView({ behavior: "smooth" }), 0);
  };

  return (
    <div className="relative min-h-screen bg-ink-950 text-ink-50 font-body overflow-x-hidden">
      <div className="grain-layer" aria-hidden />
      <Cursor />

      <header className="sticky top-0 z-50 border-b border-ink-700 bg-ink-950/90 backdrop-blur-xl">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 md:px-10 py-3 md:py-4 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-3" data-cursor="hover">
            <ArrowLeft size={17} />
            <img src={LOGO_URL} alt="Ride N' Nice" className="h-7 md:h-9 w-auto" />
          </a>
          <a href="#carrito" className="inline-flex items-center gap-2 border border-white px-3 sm:px-5 py-2.5 font-mono text-[10px] sm:text-xs uppercase tracking-[0.16em] hover:bg-white hover:text-black transition-colors" data-testid="store-cart-link">
            <ShoppingBag size={15} /> Carrito · {itemCount}
          </a>
        </div>
      </header>

      <main>
        <section className="relative min-h-[52svh] flex items-end border-b border-ink-700 scanlines overflow-hidden">
          <div className="speed-line top-[30%]" aria-hidden />
          <div className="max-w-[1600px] mx-auto w-full px-6 md:px-10 pt-24 pb-14 md:pb-20">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-ink-300">Ride N&apos; Nice / Tienda oficial</p>
            <h1 className="mt-5 font-display text-[24vw] sm:text-[18vw] lg:text-[13rem] uppercase leading-[0.72] tracking-tighter">MERCH</h1>
            <div className="mt-8 flex flex-col sm:flex-row sm:items-end justify-between gap-5 border-t border-ink-700 pt-5">
              <p className="max-w-lg text-sm md:text-base text-ink-200">Productos oficiales de la familia. Elige variante, prepara tu pedido y nosotros nos encargamos del resto.</p>
              <span className="font-mono text-[9px] uppercase tracking-[0.25em] text-ink-500">Sin cuentas · Sin pago online</span>
            </div>
          </div>
        </section>

        <section id="catalogo" className="max-w-[1600px] mx-auto px-6 md:px-10 py-16 md:py-24" aria-labelledby="catalog-title">
          <div className="flex items-end justify-between gap-4 mb-8 md:mb-12">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-ink-300">§ 01 / Catálogo</p>
              <h2 id="catalog-title" className="mt-3 font-display text-5xl sm:text-7xl uppercase leading-none">Elige tu pieza</h2>
            </div>
            {!loading && (
              <button type="button" onClick={loadCatalog} className="w-11 h-11 border border-ink-500 grid place-items-center hover:bg-white hover:text-black" aria-label="Actualizar catálogo">
                <RefreshCw size={16} />
              </button>
            )}
          </div>

          {loading && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4" aria-label="Cargando catálogo">
              {[0, 1, 2, 3].map((item) => <div key={item} className="aspect-[4/5] border border-ink-700 bg-ink-900 animate-pulse" />)}
            </div>
          )}

          {!loading && error && (
            <div role="alert" className="border-y border-ink-700 py-14">
              <p className="font-display text-3xl uppercase">Boxes cerrados temporalmente</p>
              <p className="mt-3 text-ink-300 max-w-xl">{error}</p>
              <button type="button" onClick={loadCatalog} className="mt-6 inline-flex items-center gap-2 border border-white px-5 py-3 font-mono text-xs uppercase tracking-[0.2em] hover:bg-white hover:text-black"><RefreshCw size={14} /> Reintentar</button>
            </div>
          )}

          {!loading && !error && !products.length && (
            <div className="border-y border-ink-700 py-14">
              <p className="font-display text-3xl uppercase">Próximo drop en preparación</p>
              <p className="mt-3 text-ink-300">Ahora mismo no hay productos publicados.</p>
            </div>
          )}

          {!loading && !error && products.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
              {products.map((product, index) => <ProductCard key={product.id} product={product} index={index} onSelect={selectProduct} />)}
            </div>
          )}
        </section>

        {selected && (
          <div id="detalle-producto">
            <ProductDetail product={selected} onClose={() => setSelected(null)} onAdd={addItem} />
          </div>
        )}

        <CartCheckout
          cart={cart}
          items={presentedItems}
          setQuantity={setQuantity}
          removeItem={removeItem}
          clearCart={clearCart}
          onRefresh={loadCatalog}
        />
      </main>

      <footer className="border-t border-ink-700 bg-ink-950">
        <div className="checker h-2 opacity-80" />
        <div className="max-w-[1600px] mx-auto px-6 md:px-10 py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-ink-500">Ride together · Stay family</span>
          <a href="/" className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] hover:text-white"><ArrowLeft size={14} /> Volver a la landing</a>
        </div>
      </footer>
    </div>
  );
}
