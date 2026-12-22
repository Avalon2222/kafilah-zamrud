"use client";

import { useEffect, useMemo, useState } from "react";
import { airports, seatStatus, upcoming } from "@/data/departures";
import { packages } from "@/data/packages";
import { fullAddress, site } from "@/data/site";
import { listen } from "@/lib/bus";
import { rupiah, shortDate, todayJakarta } from "@/lib/format";
import { MAX_PILGRIMS, cleanInput, quote, rooms } from "@/lib/price";
import type { QuoteInput, Room } from "@/lib/price";
import type { Text } from "@/lib/types";
import { registrationMessage, whatsappUrl } from "@/lib/wa";
import { useLang } from "./LangProvider";

const roomNames: Record<Room, Text> = {
  quad: { id: "Berempat", en: "Quad" },
  triple: { id: "Bertiga", en: "Triple" },
  double: { id: "Berdua", en: "Double" },
};

/** Formulir pendaftaran. Isinya dirangkum menjadi pesan WhatsApp, tidak ada data yang disimpan di server. */
export function Register() {
  const { t, lang } = useLang();
  const id = lang === "id";
  const today = useMemo(() => todayJakarta(), []);
  const [input, setInput] = useState<QuoteInput>(() => cleanInput({ packageId: "reguler", pilgrims: 2 }));
  const [departureId, setDepartureId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(
    () =>
      listen("register", (detail) => {
        setInput((current) => cleanInput({ ...current, ...detail, addons: detail.addons ?? current.addons }));
        setDepartureId(detail.departureId ?? "");
        setSent(false);
      }),
    [],
  );

  const result = quote(input);
  const dates = upcoming(today).filter((item) => item.packageId === result.pack.id && ["open", "few"].includes(seatStatus(item, today)));
  const departure = dates.find((item) => item.id === departureId);
  const set = (patch: Partial<QuoteInput>) => setInput((current) => cleanInput({ ...current, ...patch }));

  const nameOk = name.trim().length >= 3;
  const phoneOk = /^[+0-9][0-9\s-]{8,16}$/.test(phone.trim());
  const message = registrationMessage({ ...input, name: name || "…", phone: phone || "…", city, note, ...(departure ? { departureId: departure.id } : {}) }, lang);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!nameOk || !phoneOk) return;
    window.open(whatsappUrl(message), "_blank", "noopener");
    setSent(true);
  };

  return (
    <section className="section deep" id="daftar">
      <div className="wrap">
        <header className="head" data-reveal>
          <p className="eyebrow">{id ? "Pendaftaran" : "Registration"}</p>
          <h2>{id ? <>Niatnya sudah ada. <em>Mari kami bantu sampai berangkat.</em></> : <>The intention is there. <em>Let us take you the rest of the way.</em></>}</h2>
          <p>{id ? "Isi formulir, lalu kirim lewat WhatsApp. Tim kami membalas dengan penawaran tertulis dan jadwal konsultasi." : "Fill in the form, then send it over WhatsApp. Our team replies with a written quote and a consultation slot."}</p>
        </header>

        <div className="reg" data-reveal>
          <form className="reg-form" onSubmit={submit} noValidate>
            <div className="reg-row">
              <label className="field">
                <span>{id ? "Nama lengkap" : "Full name"}</span>
                <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={80} aria-invalid={tried && !nameOk} aria-describedby="reg-name-error" />
                {tried && !nameOk ? (
                  <small className="error" id="reg-name-error">
                    {id ? "Nama diisi minimal 3 huruf." : "Please enter at least 3 letters."}
                  </small>
                ) : null}
              </label>
              <label className="field">
                <span>{id ? "Nomor WhatsApp" : "WhatsApp number"}</span>
                <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" autoComplete="tel" placeholder="08…" maxLength={18} aria-invalid={tried && !phoneOk} aria-describedby="reg-phone-error" />
                {tried && !phoneOk ? (
                  <small className="error" id="reg-phone-error">
                    {id ? "Nomor belum lengkap. Contoh: 0812 3456 7890." : "That number looks incomplete. Example: 0812 3456 7890."}
                  </small>
                ) : null}
              </label>
            </div>

            <div className="reg-row">
              <label className="field">
                <span>{id ? "Kota domisili" : "Home city"}</span>
                <input value={city} onChange={(event) => setCity(event.target.value)} autoComplete="address-level2" maxLength={60} />
              </label>
              <label className="field">
                <span>{id ? "Paket" : "Package"}</span>
                <select
                  value={input.packageId}
                  onChange={(event) => {
                    set({ packageId: event.target.value });
                    setDepartureId("");
                  }}
                >
                  {packages.map((item) => (
                    <option key={item.id} value={item.id}>
                      {t(item.name)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="reg-row is-three">
              <label className="field">
                <span>{id ? "Tanggal berangkat" : "Departure"}</span>
                <select value={departure?.id ?? ""} onChange={(event) => setDepartureId(event.target.value)}>
                  <option value="">{id ? "Belum menentukan" : "Not decided yet"}</option>
                  {dates.map((item) => (
                    <option key={item.id} value={item.id}>
                      {shortDate(item.date, lang)} · {airports[item.from]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{id ? "Jumlah jemaah" : "Pilgrims"}</span>
                <select value={input.pilgrims} onChange={(event) => set({ pilgrims: Number(event.target.value) })}>
                  {Array.from({ length: MAX_PILGRIMS }, (_, index) => (
                    <option key={index + 1} value={index + 1}>
                      {index + 1}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{id ? "Isi kamar" : "Room sharing"}</span>
                <select value={input.room} onChange={(event) => set({ room: event.target.value as Room })}>
                  {rooms.map((room) => (
                    <option key={room} value={room}>
                      {t(roomNames[room])}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="field">
              <span>{id ? "Catatan (opsional)" : "Note (optional)"}</span>
              <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={300} placeholder={id ? "Misalnya: orang tua memakai kursi roda, ingin berangkat dari Surabaya" : "For example: a parent uses a wheelchair, we prefer to leave from Surabaya"} />
            </label>

            <div className="reg-submit">
              <p>
                <small>{id ? "Perkiraan biaya" : "Estimated cost"}</small>
                <b>{rupiah(result.total, lang)}</b>
                <span>
                  {id ? "uang muka" : "deposit"} {rupiah(result.deposit, lang)}
                </span>
              </p>
              <button type="submit" className="btn btn-gold">
                {id ? "Kirim lewat WhatsApp" : "Send via WhatsApp"}
              </button>
            </div>
            {sent ? (
              <p className="reg-done" role="status">
                {id
                  ? "WhatsApp terbuka di tab baru dengan pesan yang sudah terisi. Karena ini situs konsep, nomor tujuannya sengaja dikosongkan."
                  : "WhatsApp opened in a new tab with the message filled in. As this is a concept site, the recipient number is left blank on purpose."}
              </p>
            ) : null}
          </form>

          <aside className="reg-side">
            <h3 className="mono">{id ? "Pratinjau pesan" : "Message preview"}</h3>
            <pre className="reg-preview">{message}</pre>
            <dl className="reg-office">
              <div>
                <dt>{id ? "Kantor" : "Office"}</dt>
                <dd>{fullAddress}</dd>
              </div>
              <div>
                <dt>{id ? "Jam layanan" : "Hours"}</dt>
                <dd>{t(site.hours)}</dd>
              </div>
              <div>
                <dt>{id ? "Izin" : "Licences"}</dt>
                <dd>
                  {site.licence.ppiu[lang]}
                  <br />
                  {site.licence.pihk[lang]}
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </section>
  );
}
