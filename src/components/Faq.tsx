"use client";

import { useState } from "react";
import { faqs } from "@/data/content";
import { site } from "@/data/site";
import { useLang } from "./LangProvider";

/** Tanya jawab. Satu jawaban terbuka pada satu waktu. */
export function Faq() {
  const { t, lang } = useLang();
  const id = lang === "id";
  const [open, setOpen] = useState<string | null>(faqs[0]!.id);
  return (
    <section className="section paper is-alt" id="tanya">
      <div className="wrap faq">
        <header className="head faq-head" data-reveal>
          <p className="eyebrow">{id ? "Tanya jawab" : "Questions"}</p>
          <h2>{id ? <>Yang paling sering <em>ditanyakan.</em></> : <>What people <em>ask most.</em></>}</h2>
          <p>{id ? `Belum terjawab? ${site.assistant}, asisten kami, bisa menghitung biaya, mencarikan jadwal, dan melacak kode pendaftaran.` : `Not covered here? ${site.assistant}, our assistant, can work out costs, find dates and look up a tracking code.`}</p>
          <button type="button" className="btn btn-dark" data-open-chat>
            {id ? `Tanya ${site.assistant}` : `Ask ${site.assistant}`}
          </button>
        </header>
        <div className="faq-list">
          {faqs.map((item, index) => {
            const on = open === item.id;
            return (
              <div key={item.id} className={`faq-item${on ? " is-open" : ""}`} data-reveal style={{ "--delay": `${index * 0.04}s` } as React.CSSProperties}>
                <h3>
                  <button type="button" aria-expanded={on} aria-controls={`faq-${item.id}`} id={`faq-btn-${item.id}`} onClick={() => setOpen(on ? null : item.id)}>
                    {t(item.q)}
                    <span aria-hidden="true" />
                  </button>
                </h3>
                <div className="faq-body" id={`faq-${item.id}`} role="region" aria-labelledby={`faq-btn-${item.id}`} hidden={!on}>
                  <p>{t(item.a)}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
