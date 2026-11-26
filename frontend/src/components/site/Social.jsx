import Marquee from "react-fast-marquee";
import { ArrowUpRight } from "lucide-react";
import { SOCIALS, TICKERS } from "../../lib/data";

export default function Social() {
  return (
    <section
      id="redes"
      data-testid="social-links-section"
      className="relative bg-ink-950 py-24 md:py-40 border-t border-ink-700 overflow-hidden"
    >
      <div className="max-w-[1600px] mx-auto px-6 md:px-10 mb-12 md:mb-16 flex items-end justify-between">
        <div>
          <span className="font-mono text-[10px] tracking-[0.3em] uppercase text-ink-300 block mb-6">
            § 05 / Conecta
          </span>
          <h2 className="font-display uppercase leading-[0.82] tracking-tighter text-6xl sm:text-7xl md:text-9xl">
            REDES
          </h2>
        </div>
        <p className="hidden md:block text-ink-300 max-w-xs text-sm">
          Por aquí publicamos las rutas antes que nadie, compartimos fotos y
          anunciamos quedadas. Dale follow.
        </p>
      </div>

      <ul
        data-testid="social-list"
        className="max-w-[1600px] mx-auto px-6 md:px-10 border-t border-ink-700"
      >
        {SOCIALS.map((social, index) => (
          <li
            key={social.id}
            data-testid={`social-${social.id}`}
            className="group border-b border-ink-700 py-6 md:py-10 relative"
          >
            <a
              href={social.href}
              target="_blank"
              rel="noreferrer noopener"
              className="flex items-center justify-between gap-3 md:gap-6"
            >
              <div className="flex items-baseline gap-2 sm:gap-4 md:gap-6 overflow-hidden min-w-0">
                <span className="font-mono text-[10px] md:text-xs tracking-[0.25em] uppercase text-ink-300 shrink-0">
                  / 0{index + 1}
                </span>
                <span className="font-display uppercase leading-[0.85] tracking-tighter text-4xl sm:text-6xl md:text-[8rem] group-hover:[text-shadow:2px_2px_0_#fff,_-2px_-2px_0_#fff] transition-all duration-200 relative truncate">
                  {social.label}
                </span>
              </div>

              <div className="flex items-center gap-4 md:gap-6 shrink-0">
                <span className="hidden md:inline font-mono text-xs tracking-[0.25em] uppercase text-ink-300">
                  {social.handle}
                </span>
                <span className="w-11 h-11 md:w-16 md:h-16 border border-white flex items-center justify-center group-hover:bg-white group-hover:text-black transition-colors">
                  <ArrowUpRight size={16} className="md:hidden" />
                  <ArrowUpRight size={18} className="hidden md:inline" />
                </span>
              </div>
            </a>
          </li>
        ))}
      </ul>

      <div className="mt-16 md:mt-24 border-y border-ink-700 py-4">
        <div className="marquee-fade">
          <Marquee gradient={false} speed={50} direction="right">
            {TICKERS.concat(TICKERS).map((ticker, index) => (
              <span
                key={index}
                className="font-display uppercase text-xl md:text-2xl tracking-tight mx-8 flex items-center gap-6 text-ink-200"
              >
                {ticker}
                <span className="inline-block w-2 h-2 rotate-45 bg-ink-200" />
              </span>
            ))}
          </Marquee>
        </div>
      </div>
    </section>
  );
}
