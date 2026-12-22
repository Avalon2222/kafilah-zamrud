"use client";

import { useEffect, useMemo, useState } from "react";
import { findPackage } from "@/data/packages";
import { bookingCodes, findBooking, stepNames, stepOrder } from "@/data/tracker";
import { listen } from "@/lib/bus";
import { longDate, rupiah, shortDate, todayJakarta } from "@/lib/format";
import { readCode, summarize } from "@/lib/track";
import { useLang } from "./LangProvider";

/** Lacak pendaftaran: delapan tahap dari mendaftar sampai berangkat, pembayaran, dan kelengkapan dokumen. */
export function Tracker() {
  const { t, lang } = useLang();
  const id = lang === "id";
  const today = useMemo(() => todayJakarta(), []);
  const [code, setCode] = useState(bookingCodes[0]!);
  const [draft, setDraft] = useState("");
  const [missing, setMissing] = useState("");

  const open = (raw: string) => {
    const read = readCode(raw);
    if (read && findBooking(read)) {
      setCode(read);
      setMissing("");
      setDraft("");
    } else {
      setMissing(raw.trim().toUpperCase().slice(0, 12) || "—");
    }
  };

  useEffect(() => {
    const show = (raw: string) => {
      const read = readCode(raw);
      if (read && findBooking(read)) {
        setCode(read);
        setMissing("");
      }
    };
    // Tautan seperti ?kode=KZ-2702#lacak langsung membuka pendaftarannya.
    show(new URLSearchParams(window.location.search).get("kode") ?? "");
    return listen("track", show);
  }, []);

  const booking = findBooking(code)!;
  const pack = findPackage(booking.packageId)!;
  const view = summarize(booking, today);

  const countdown = booking.estimated
    ? { big: booking.date.slice(0, 4), small: id ? "perkiraan tahun berangkat" : "estimated year of departure" }
    : view.daysLeft > 0
      ? { big: String(view.daysLeft), small: id ? "hari menuju keberangkatan" : "days until departure" }
      : view.daysLeft === 0
        ? { big: id ? "Hari ini" : "Today", small: id ? "jadwal keberangkatan" : "departure day" }
        : { big: "✓", small: id ? "sudah berangkat" : "already departed" };

  return (
    <section className="section ink" id="lacak">
      <div className="wrap">
        <header className="head" data-reveal>
          <p className="eyebrow">{id ? "Lacak pendaftaran" : "Track your registration"}</p>
          <h2>{id ? <>Dari daftar sampai berangkat, <em>semuanya terlihat.</em></> : <>From sign-up to take-off, <em>all in view.</em></>}</h2>
          <p>{id ? "Tiap jemaah mendapat kode lacak. Di sini tiga kode contoh bisa dicoba." : "Every pilgrim gets a tracking code. Three sample codes are ready to try here."}</p>
        </header>

        <div className="track-bar" data-reveal>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              open(draft);
            }}
          >
            <label htmlFor="track-code">{id ? "Kode lacak" : "Tracking code"}</label>
            <input id="track-code" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="KZ-2611" autoComplete="off" spellCheck={false} maxLength={12} />
            <button type="submit" className="btn btn-gold btn-small">
              {id ? "Lacak" : "Track"}
            </button>
          </form>
          <div className="chips is-dark" role="group" aria-label={id ? "Kode contoh" : "Sample codes"}>
            {bookingCodes.map((item) => (
              <button key={item} type="button" aria-pressed={item === code && !missing} onClick={() => open(item)}>
                {item}
              </button>
            ))}
          </div>
        </div>
        {missing ? (
          <p className="track-miss" role="status">
            {id ? `Kode ${missing} belum terdaftar di data contoh. Coba salah satu kode di atas.` : `Code ${missing} is not in the sample data. Try one of the codes above.`}
          </p>
        ) : null}

        <div className="track" aria-live="polite">
          <div className="track-head">
            <div>
              <p className="mono">{booking.code}</p>
              <h3>{booking.name}</h3>
              <p>
                {t(pack.name)} · {booking.pilgrims} {id ? "jemaah" : booking.pilgrims === 1 ? "pilgrim" : "pilgrims"} · {booking.estimated ? (id ? `perkiraan berangkat ${booking.date.slice(0, 4)}` : `estimated departure ${booking.date.slice(0, 4)}`) : longDate(booking.date, lang)}
              </p>
            </div>
            <div className="track-count">
              <b>{countdown.big}</b>
              <span>{countdown.small}</span>
            </div>
          </div>

          <ol className="steps" style={{ "--done": Math.min(1, (view.done - (view.active ? 0 : 1)) / (stepOrder.length - 1)) } as React.CSSProperties}>
            {stepOrder.map((stepId, index) => {
              const step = booking.steps[stepId];
              return (
                <li key={stepId} className={`is-${step.state}`}>
                  <span className="steps-dot" aria-hidden="true">
                    {step.state === "done" ? "✓" : index + 1}
                  </span>
                  <b>{t(stepNames[stepId])}</b>
                  <small>
                    {step.state === "done" ? (id ? "Selesai" : "Done") : step.state === "active" ? (id ? "Sedang berjalan" : "In progress") : id ? "Menunggu" : "Waiting"}
                    {step.date ? ` · ${shortDate(step.date, lang)}` : ""}
                  </small>
                  {step.note ? <em>{t(step.note)}</em> : null}
                </li>
              );
            })}
          </ol>

          <div className="track-grid">
            <div className="track-card">
              <h4 className="mono">{id ? "Pembayaran" : "Payments"}</h4>
              <p className="track-money">
                {rupiah(view.paid, lang)} <small>{id ? "dari" : "of"} {rupiah(booking.total, lang)}</small>
              </p>
              <span className="meter" role="img" aria-label={`${view.paidShare}%`}>
                <i style={{ width: `${view.paidShare}%` }} />
              </span>
              <ul className="track-pay">
                {booking.payments.map((item) => (
                  <li key={item.date}>
                    <span>
                      {shortDate(item.date, lang)} · {t(item.label)}
                    </span>
                    <b>{rupiah(item.amount, lang)}</b>
                  </li>
                ))}
                <li className="is-sum">
                  <span>{view.remaining ? (id ? "Sisa yang belum dibayar" : "Still to pay") : id ? "Lunas" : "Paid in full"}</span>
                  <b>{view.remaining ? rupiah(view.remaining, lang) : "✓"}</b>
                </li>
              </ul>
            </div>

            <div className="track-card">
              <h4 className="mono">{id ? "Dokumen" : "Documents"}</h4>
              <ul className="track-docs">
                {booking.documents.map((item) => (
                  <li key={item.name.id} className={item.ok ? "is-ok" : "is-missing"}>
                    <span aria-hidden="true">{item.ok ? "✓" : "!"}</span>
                    {t(item.name)}
                    <small>{item.ok ? (id ? "diterima" : "received") : id ? "belum ada" : "missing"}</small>
                  </li>
                ))}
              </ul>
            </div>

            <div className="track-card is-note">
              <h4 className="mono">{id ? "Catatan tim" : "Team note"}</h4>
              <p>{t(booking.note)}</p>
              <dl>
                <div>
                  <dt>{id ? "Pembimbing" : "Guide"}</dt>
                  <dd>{booking.guide}</dd>
                </div>
                <div>
                  <dt>{id ? "Tahap sekarang" : "Current stage"}</dt>
                  <dd>{view.active ? t(stepNames[view.active]) : id ? "Selesai" : "Complete"}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
