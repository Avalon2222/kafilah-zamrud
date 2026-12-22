"use client";

import { useEffect, useState } from "react";
import { checklist } from "@/data/content";
import { useLang } from "./LangProvider";

const KEY = "kafilah:siap";
const total = checklist.reduce((sum, group) => sum + group.items.length, 0);

/** Daftar persiapan yang bisa dicentang. Centangnya disimpan di perangkat pengunjung. */
export function Checklist() {
  const { t, lang } = useLang();
  const id = lang === "id";
  const [done, setDone] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
      if (Array.isArray(saved)) setDone(saved.filter((item): item is string => typeof item === "string"));
    } catch {
      // Penyimpanan tidak tersedia: daftar tetap bisa dipakai, hanya tidak tersimpan.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(done));
    } catch {
      // Diabaikan, lihat catatan di atas.
    }
  }, [done, ready]);

  const toggle = (key: string) => setDone((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  const count = done.filter((key) => checklist.some((group) => group.items.some((item) => `${group.id}.${item.id}` === key))).length;
  const share = Math.round((count / total) * 100);

  return (
    <section className="section paper is-alt" id="persiapan">
      <div className="wrap prep">
        <header className="head prep-head" data-reveal>
          <p className="eyebrow">{id ? "Persiapan berangkat" : "Getting ready"}</p>
          <h2>{id ? <>Siapkan satu per satu, <em>centang yang sudah.</em></> : <>Prepare step by step, <em>tick what is done.</em></>}</h2>
          <p>{id ? "Centang tersimpan di perangkat ini, jadi bisa dilanjutkan kapan saja." : "Your ticks are saved on this device, so you can carry on any time."}</p>
          <div className="prep-meter" role="img" aria-label={id ? `${count} dari ${total} siap` : `${count} of ${total} ready`}>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" className="ring-base" />
              <circle cx="60" cy="60" r="52" className="ring-fill" pathLength="100" strokeDasharray={`${share} 100`} />
            </svg>
            <p>
              <b>{share}%</b>
              <span>
                {count} / {total} {id ? "siap" : "ready"}
              </span>
            </p>
          </div>
          {count ? (
            <button type="button" className="link" onClick={() => setDone([])}>
              {id ? "Kosongkan centang" : "Clear all ticks"}
            </button>
          ) : null}
        </header>

        <div className="prep-groups">
          {checklist.map((group, index) => {
            const got = group.items.filter((item) => done.includes(`${group.id}.${item.id}`)).length;
            return (
              <fieldset key={group.id} className="prep-group" data-reveal style={{ "--delay": `${index * 0.06}s` } as React.CSSProperties}>
                <legend>
                  {t(group.name)}
                  <span className="mono">
                    {got}/{group.items.length}
                  </span>
                </legend>
                {group.items.map((item) => {
                  const key = `${group.id}.${item.id}`;
                  return (
                    <label key={key} className="check">
                      <input type="checkbox" checked={done.includes(key)} onChange={() => toggle(key)} />
                      <span>{t(item.label)}</span>
                    </label>
                  );
                })}
              </fieldset>
            );
          })}
        </div>
      </div>
    </section>
  );
}
