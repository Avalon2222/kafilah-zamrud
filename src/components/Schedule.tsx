"use client";

import { useMemo, useState } from "react";
import { airports, returnDate, seatStatus, upcoming } from "@/data/departures";
import type { SeatStatus } from "@/data/departures";
import { findPackage, kinds } from "@/data/packages";
import type { PackageKind } from "@/data/packages";
import { send } from "@/lib/bus";
import { monthName, rupiah, shortDate, todayJakarta } from "@/lib/format";
import type { Text } from "@/lib/types";
import { useLang } from "./LangProvider";

const statusNames: Record<SeatStatus, Text> = {
  open: { id: "Tersedia", en: "Available" },
  few: { id: "Hampir penuh", en: "Almost full" },
  full: { id: "Penuh", en: "Full" },
  closed: { id: "Pendaftaran ditutup", en: "Registration closed" },
};

const filters: ("all" | PackageKind)[] = ["all", "umrah", "plus", "ramadhan", "haji"];

/** Jadwal keberangkatan dengan sisa kursi. Tanggal yang sudah lewat tidak ditampilkan. */
export function Schedule() {
  const { t, lang } = useLang();
  const id = lang === "id";
  const today = useMemo(() => todayJakarta(), []);
  const [kind, setKind] = useState<(typeof filters)[number]>("all");
  const [from, setFrom] = useState<"all" | "CGK" | "SUB">("all");
  const [more, setMore] = useState(false);

  const list = upcoming(today).filter((item) => (kind === "all" || findPackage(item.packageId)?.kind === kind) && (from === "all" || item.from === from));
  const shown = more ? list : list.slice(0, 7);

  return (
    <section className="section ink" id="jadwal">
      <div className="wrap">
        <header className="head" data-reveal>
          <p className="eyebrow">{id ? "Jadwal keberangkatan" : "Departure schedule"}</p>
          <h2>{id ? <>Pilih tanggal, <em>lihat sisa kursinya.</em></> : <>Pick a date, <em>see the seats left.</em></>}</h2>
          <p>
            {id
              ? "Pendaftaran ditutup 30 hari sebelum berangkat karena proses visa. Tanggal Ramadhan dan haji mengikuti perkiraan kalender."
              : "Registration closes 30 days before departure because of visa processing. Ramadan and hajj dates follow the projected calendar."}
          </p>
        </header>

        <div className="sched-tools" data-reveal>
          <div className="chips is-dark" role="group" aria-label={id ? "Saring jenis paket" : "Filter by package type"}>
            {filters.map((item) => (
              <button key={item} type="button" aria-pressed={kind === item} onClick={() => setKind(item)}>
                {item === "all" ? (id ? "Semua" : "All") : t(kinds[item])}
              </button>
            ))}
          </div>
          <label className="field-inline">
            <span>{id ? "Berangkat dari" : "Departing from"}</span>
            <select value={from} onChange={(event) => setFrom(event.target.value as typeof from)}>
              <option value="all">{id ? "Semua bandara" : "All airports"}</option>
              <option value="CGK">{airports.CGK}</option>
              <option value="SUB">{airports.SUB}</option>
            </select>
          </label>
        </div>

        {shown.length ? (
          <ul className="sched">
            {shown.map((item) => {
              const pack = findPackage(item.packageId)!;
              const status = seatStatus(item, today);
              const month = Number(item.date.slice(5, 7));
              const filled = Math.round(((pack.group - item.left) / pack.group) * 100);
              const can = status === "open" || status === "few";
              return (
                <li key={item.id} className={`sched-row is-${status}`}>
                  <div className="sched-date">
                    <b>{Number(item.date.slice(8, 10))}</b>
                    <span>
                      {monthName(month, lang, true)} {item.date.slice(0, 4)}
                    </span>
                  </div>
                  <div className="sched-main">
                    <h3>{t(pack.name)}</h3>
                    <p>
                      {pack.days} {id ? "hari" : "days"} · {id ? "pulang" : "returns"} {shortDate(returnDate(item), lang)} · {airports[item.from]}
                    </p>
                    <p className="mono">{item.id}</p>
                  </div>
                  <div className="sched-seats">
                    <span className="seat-bar" aria-hidden="true">
                      <i style={{ width: `${filled}%` }} />
                    </span>
                    <p>
                      <span className={`dot is-${status}`} />
                      {t(statusNames[status])}
                      {can ? ` · ${id ? `sisa ${item.left} dari ${pack.group} kursi` : `${item.left} of ${pack.group} seats left`}` : ""}
                    </p>
                  </div>
                  <div className="sched-price">
                    <small>{id ? "mulai" : "from"}</small>
                    {rupiah(pack.price, lang)}
                  </div>
                  <div className="sched-act">
                    {can ? (
                      <a className="btn btn-gold btn-small" href="#daftar" onClick={() => send("register", { packageId: pack.id, departureId: item.id })}>
                        {id ? "Daftar" : "Register"}
                      </a>
                    ) : (
                      <a className="btn btn-ghost btn-small" href="#daftar" onClick={() => send("register", { packageId: pack.id })}>
                        {pack.kind === "haji" ? (id ? "Daftar porsi" : "Join the queue") : id ? "Jadwal lain" : "Other dates"}
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="empty">{id ? "Belum ada jadwal untuk pilihan ini. Coba ganti penyaringnya, atau tinggalkan kontak di formulir pendaftaran." : "No dates match this filter yet. Try another one, or leave your details in the registration form."}</p>
        )}

        {list.length > 7 ? (
          <button type="button" className="btn btn-ghost sched-more" onClick={() => setMore((value) => !value)}>
            {more ? (id ? "Tampilkan lebih sedikit" : "Show fewer") : id ? `Tampilkan semua (${list.length})` : `Show all (${list.length})`}
          </button>
        ) : null}
      </div>
    </section>
  );
}
