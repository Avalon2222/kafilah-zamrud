"use client";

import { useEffect, useMemo, useState } from "react";
import { airports, seatStatus, upcoming } from "@/data/departures";
import { addonIds, addons, packages } from "@/data/packages";
import type { AddonId } from "@/data/packages";
import { listen, send } from "@/lib/bus";
import { addDays, longDate, rupiah, shortDate, todayJakarta } from "@/lib/format";
import { MAX_PILGRIMS, cleanInput, inputFromQuery, queryFromInput, quote, roomSize, rooms, savingsPlan } from "@/lib/price";
import type { QuoteInput, Room } from "@/lib/price";
import type { Text } from "@/lib/types";
import { useLang } from "./LangProvider";

const roomNames: Record<Room, Text> = {
  quad: { id: "Berempat", en: "Quad" },
  triple: { id: "Bertiga", en: "Triple" },
  double: { id: "Berdua", en: "Double" },
};

/** Kalkulator biaya: paket, jumlah jemaah, kamar, layanan tambahan, lalu rencana cicilan sampai pelunasan. */
export function Calculator() {
  const { t, lang } = useLang();
  const id = lang === "id";
  const today = useMemo(() => todayJakarta(), []);
  const [input, setInput] = useState<QuoteInput>(() => cleanInput({ packageId: "reguler", pilgrims: 2 }));
  const [departureId, setDepartureId] = useState("");
  const [copied, setCopied] = useState(false);

  // Isi dari tautan yang dibagikan, atau dari bagian lain halaman (kartu paket dan obrolan).
  useEffect(() => {
    const fromUrl = inputFromQuery(new URLSearchParams(window.location.search));
    if (fromUrl) setInput(cleanInput(fromUrl));
    return listen("cost", (detail) => {
      setInput((current) => cleanInput({ ...current, ...detail, addons: detail.addons ?? current.addons }));
      if (detail.departureId) setDepartureId(detail.departureId);
    });
  }, []);

  const result = quote(input);
  const pack = result.pack;
  const dates = upcoming(today).filter((item) => item.packageId === pack.id && ["open", "few"].includes(seatStatus(item, today)));
  const departure = dates.find((item) => item.id === departureId) ?? dates[0];
  const plan = savingsPlan(result, departure, today);
  const beds = roomSize[input.room];
  const roomsNeeded = Math.ceil(input.pilgrims / beds);

  const set = (patch: Partial<QuoteInput>) => setInput((current) => cleanInput({ ...current, ...patch }));
  const toggle = (addon: AddonId) => set({ addons: input.addons.includes(addon) ? input.addons.filter((item) => item !== addon) : [...input.addons, addon] });

  const share = async () => {
    const link = `${window.location.origin}${window.location.pathname}?${queryFromInput(input)}#biaya`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt(id ? "Salin tautan ini" : "Copy this link", link);
    }
  };

  const lineName = (line: (typeof result.lines)[number]) => {
    if (line.id === "paket") return `${t(pack.name)} (${id ? "kamar berempat" : "quad room"})`;
    if (line.id === "kamar") return id ? `Kamar ${t(roomNames[input.room]).toLowerCase()}` : `${t(roomNames[input.room])} room`;
    return t(addons[line.id].name);
  };

  return (
    <section className="section paper" id="biaya">
      <div className="wrap">
        <header className="head" data-reveal>
          <p className="eyebrow">{id ? "Kalkulator biaya" : "Cost calculator"}</p>
          <h2>{id ? <>Hitung sendiri, <em>tanpa biaya tersembunyi.</em></> : <>Work it out yourself, <em>no hidden fees.</em></>}</h2>
          <p>{id ? "Angka di sini sama dengan yang dipakai tim kami saat membuat penawaran. Ubah pilihan, totalnya langsung berganti." : "These are the same figures our team uses for a quote. Change any option and the total updates at once."}</p>
        </header>

        <div className="calc" data-reveal>
          <form className="calc-form" onSubmit={(event) => event.preventDefault()}>
            <label className="field">
              <span>{id ? "Paket" : "Package"}</span>
              <select value={input.packageId} onChange={(event) => set({ packageId: event.target.value })}>
                {packages.map((item) => (
                  <option key={item.id} value={item.id}>
                    {t(item.name)} · {item.days} {id ? "hari" : "days"} · {rupiah(item.price, lang)}
                  </option>
                ))}
              </select>
            </label>

            <div className="field">
              <span id="calc-pilgrims">{id ? "Jumlah jemaah" : "Pilgrims"}</span>
              <div className="stepper" role="group" aria-labelledby="calc-pilgrims">
                <button type="button" aria-label={id ? "Kurangi" : "Fewer"} disabled={input.pilgrims <= 1} onClick={() => set({ pilgrims: input.pilgrims - 1 })}>
                  −
                </button>
                <output aria-live="polite">{input.pilgrims}</output>
                <button type="button" aria-label={id ? "Tambah" : "More"} disabled={input.pilgrims >= MAX_PILGRIMS} onClick={() => set({ pilgrims: input.pilgrims + 1 })}>
                  +
                </button>
              </div>
            </div>

            <fieldset className="field">
              <legend>{id ? "Isi kamar" : "Room sharing"}</legend>
              <div className="segments">
                {rooms.map((room) => (
                  <label key={room} className={input.room === room ? "is-on" : ""}>
                    <input type="radio" name="room" value={room} checked={input.room === room} onChange={() => set({ room })} />
                    <b>{t(roomNames[room])}</b>
                    <small>{room === "quad" ? (id ? "harga dasar" : "base price") : `+${rupiah(pack.rooms[room], lang)}`}</small>
                  </label>
                ))}
              </div>
              <p className="hint">
                {id ? `${roomsNeeded} kamar untuk ${input.pilgrims} jemaah.` : `${roomsNeeded} ${roomsNeeded === 1 ? "room" : "rooms"} for ${input.pilgrims} ${input.pilgrims === 1 ? "pilgrim" : "pilgrims"}.`}
                {input.pilgrims % beds ? (id ? " Sisa tempat tidur digabung dengan jemaah lain yang sejenis." : " Spare beds are shared with other pilgrims of the same gender.") : ""}
              </p>
            </fieldset>

            <fieldset className="field">
              <legend>{id ? "Layanan tambahan (per orang)" : "Extras (per person)"}</legend>
              <div className="options">
                {addonIds.map((addon) => {
                  const included = pack.included.includes(addon);
                  return (
                    <label key={addon} className={`option${included ? " is-included" : ""}${input.addons.includes(addon) ? " is-on" : ""}`}>
                      <input type="checkbox" checked={included || input.addons.includes(addon)} disabled={included} onChange={() => toggle(addon)} />
                      <span>
                        <b>{t(addons[addon].name)}</b>
                        <small>{t(addons[addon].note)}</small>
                      </span>
                      <em>{included ? (id ? "termasuk" : "included") : `+${rupiah(addons[addon].price, lang)}`}</em>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <label className="field">
              <span>{id ? "Tanggal berangkat" : "Departure date"}</span>
              <select value={departure?.id ?? ""} onChange={(event) => setDepartureId(event.target.value)} disabled={!dates.length}>
                {dates.length ? (
                  dates.map((item) => (
                    <option key={item.id} value={item.id}>
                      {longDate(item.date, lang)} · {airports[item.from]} · {id ? `sisa ${item.left} kursi` : `${item.left} seats left`}
                    </option>
                  ))
                ) : (
                  <option value="">{pack.kind === "haji" ? (id ? "Mengikuti nomor porsi" : "Follows your queue number") : id ? "Jadwal berikutnya segera dibuka" : "Next dates opening soon"}</option>
                )}
              </select>
            </label>
          </form>

          <aside className="calc-result" aria-live="polite">
            <p className="mono">{id ? "Perkiraan biaya" : "Estimated cost"}</p>
            <p className="calc-total">{rupiah(result.total, lang)}</p>
            <p className="calc-sub">
              {input.pilgrims} {id ? "jemaah" : input.pilgrims === 1 ? "pilgrim" : "pilgrims"} × {rupiah(result.perPerson, lang)}
            </p>
            <ul className="calc-lines">
              {result.lines.map((line) => (
                <li key={line.id}>
                  <span>{lineName(line)}</span>
                  <b>{rupiah(line.amount, lang)}</b>
                </li>
              ))}
              <li className="is-sum">
                <span>{id ? "Per orang" : "Per person"}</span>
                <b>{rupiah(result.perPerson, lang)}</b>
              </li>
            </ul>

            <div className="plan">
              <div className="plan-bar" aria-hidden="true">
                <i style={{ width: `${Math.round((result.deposit / result.total) * 100)}%` }} />
              </div>
              <dl>
                <div>
                  <dt>{id ? "Uang muka" : "Deposit"}</dt>
                  <dd>{rupiah(result.deposit, lang)}</dd>
                </div>
                <div>
                  <dt>{id ? "Sisa biaya" : "Balance"}</dt>
                  <dd>{rupiah(result.remaining, lang)}</dd>
                </div>
              </dl>
              <p className="plan-note">
                {pack.kind === "haji"
                  ? id
                    ? "Setoran awal mengamankan nomor porsi. Sisanya ditabung selama masa tunggu dan dilunasi mengikuti jadwal dari pemerintah."
                    : "The initial deposit secures your queue number. The balance is saved during the wait and settled on the government's schedule."
                  : plan && departure
                    ? id
                      ? `Dicicil ${plan.months} bulan: ${rupiah(plan.monthly, lang)} per bulan, lunas paling lambat ${shortDate(addDays(departure.date, -30), lang)}.`
                      : `Over ${plan.months} months: ${rupiah(plan.monthly, lang)} a month, settled by ${shortDate(addDays(departure.date, -30), lang)}.`
                    : departure
                      ? id
                        ? "Keberangkatan sudah dekat, jadi sisa biaya dilunasi sekaligus setelah uang muka."
                        : "Departure is close, so the balance is paid in full after the deposit."
                      : id
                        ? "Cicilan dihitung setelah tanggal berangkat dipilih."
                        : "Instalments are worked out once a departure date is chosen."}
              </p>
            </div>

            <div className="calc-actions">
              <a className="btn btn-gold" href="#daftar" onClick={() => send("register", { ...input, ...(departure ? { departureId: departure.id } : {}) })}>
                {id ? "Daftar dengan rincian ini" : "Register with this quote"}
              </a>
              <button type="button" className="btn btn-ghost" onClick={share}>
                {copied ? (id ? "Tautan tersalin" : "Link copied") : id ? "Salin tautan hitungan" : "Copy quote link"}
              </button>
            </div>
            <p className="calc-foot">{id ? "Harga contoh untuk demo. Belum termasuk paspor, vaksin, dan keperluan pribadi." : "Sample prices for this demo. Passport, vaccinations and personal spending are not included."}</p>
          </aside>
        </div>
      </div>
    </section>
  );
}

