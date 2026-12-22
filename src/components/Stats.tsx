"use client";

import { useEffect, useRef, useState } from "react";
import { stats } from "@/data/content";
import { number } from "@/lib/format";
import { useLang } from "./LangProvider";

function Counter({ value, suffix }: { value: number; suffix?: string }) {
  const { lang } = useLang();
  const node = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    const target = node.current;
    if (!target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watcher.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / 1400);
          setShown(Math.round(value * (1 - (1 - t) ** 3)));
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        setShown(0);
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    watcher.observe(target);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return (
    <span ref={node}>
      {number(shown, lang)}
      {suffix}
    </span>
  );
}

/** Empat angka ringkas tepat di bawah adegan pembuka. */
export function Stats() {
  const { t, lang } = useLang();
  const id = lang === "id";
  return (
    <section className="stats" aria-label={id ? "Angka ringkas" : "Key figures"}>
      <div className="wrap">
        <p className="stats-lead" data-reveal>
          {id ? (
            <>
              Perjalanan tadi kami jalani <em>bersama jemaah</em> setiap bulan. Di bawah ini rinciannya: paket, jadwal, biaya, sampai cara memantau pendaftaran Anda.
            </>
          ) : (
            <>
              We make that journey <em>with our pilgrims</em> every month. Below are the details: packages, dates, costs and how to follow your registration.
            </>
          )}
        </p>
        <dl className="stats-grid">
          {stats.map((item, index) => (
            <div key={item.label.id} data-reveal style={{ "--delay": `${index * 0.08}s` } as React.CSSProperties}>
              <dd>
                <Counter value={item.value} suffix={item.suffix} />
              </dd>
              <dt>{t(item.label)}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
