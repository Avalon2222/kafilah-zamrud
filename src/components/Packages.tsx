"use client";

import { useMemo, useState } from "react";
import { seatStatus, upcoming } from "@/data/departures";
import { kinds, packages } from "@/data/packages";
import type { Package, PackageKind, Place } from "@/data/packages";
import { send } from "@/lib/bus";
import { meters, rupiah, shortDate, todayJakarta } from "@/lib/format";
import type { Text } from "@/lib/types";
import { useLang } from "./LangProvider";

const filters: ("all" | PackageKind)[] = ["all", "umrah", "plus", "ramadhan", "haji"];

type Spot = { x: number; y: number; side: "top" | "bottom" };

const names: Record<Place, Text> = {
  jakarta: { id: "Jakarta", en: "Jakarta" },
  istanbul: { id: "Istanbul", en: "Istanbul" },
  madinah: { id: "Madinah", en: "Madinah" },
  jeddah: { id: "Jeddah", en: "Jeddah" },
  makkah: { id: "Makkah", en: "Makkah" },
  thaif: { id: "Thaif", en: "Taif" },
  armuzna: { id: "Arafah", en: "Arafat" },
};

/** Letak tiap tempat pada peta rute sederhana (bukan skala sebenarnya): satu tata letak lebar, satu untuk layar sempit. */
const layouts: Record<"wide" | "compact", { width: number; height: number; spots: Record<Place, Spot> }> = {
  wide: {
    width: 640,
    height: 240,
    spots: {
      jakarta: { x: 548, y: 196, side: "bottom" },
      istanbul: { x: 96, y: 36, side: "top" },
      madinah: { x: 150, y: 112, side: "top" },
      jeddah: { x: 108, y: 168, side: "bottom" },
      makkah: { x: 176, y: 178, side: "bottom" },
      thaif: { x: 236, y: 150, side: "top" },
      armuzna: { x: 232, y: 204, side: "bottom" },
    },
  },
  compact: {
    width: 340,
    height: 250,
    spots: {
      jakarta: { x: 292, y: 208, side: "bottom" },
      istanbul: { x: 56, y: 40, side: "top" },
      madinah: { x: 86, y: 112, side: "top" },
      jeddah: { x: 50, y: 172, side: "bottom" },
      makkah: { x: 124, y: 190, side: "bottom" },
      thaif: { x: 182, y: 152, side: "top" },
      armuzna: { x: 196, y: 218, side: "bottom" },
    },
  },
};

function RouteMap({ pack, active, layout }: { pack: Package; active: number; layout: "wide" | "compact" }) {
  const { t, lang } = useLang();
  const { width, height, spots } = layouts[layout];
  const stops = pack.itinerary.map((day) => day.place);
  const unique = [...new Set(stops)];
  const lift = (far: number) => (far > width * 0.3 ? far * 0.3 : far * 0.18);
  const curve = (a: Place, b: Place) => {
    const from = spots[a];
    const to = spots[b];
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    return `M${from.x} ${from.y} Q${(from.x + to.x) / 2} ${(from.y + to.y) / 2 - lift(far)} ${to.x} ${to.y}`;
  };
  // Lama terbang ruas pertama, ditulis di puncak lengkungnya.
  const first = stops[1] ? { from: spots[stops[0]!], to: spots[stops[1]] } : null;
  const hours = stops[1] === "istanbul" ? 12 : 9.5;
  return (
    <svg className={`route-map is-${layout}`} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={stops.map((stop) => t(names[stop])).join(", ")}>
      <defs>
        <pattern id={`route-grid-${layout}`} width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V32" fill="none" stroke="currentColor" strokeWidth="0.6" opacity="0.1" />
        </pattern>
      </defs>
      <rect width={width} height={height} fill={`url(#route-grid-${layout})`} />
      {stops.slice(1).map((stop, index) => (
        <path key={`${stops[index]}-${stop}-${index}`} className={`route-leg${index < active ? " is-done" : ""}${index === active - 1 ? " is-now" : ""}`} d={curve(stops[index]!, stop)} />
      ))}
      {first ? (
        <text className="route-hours" x={(first.from.x + first.to.x) / 2} y={(first.from.y + first.to.y) / 2 - lift(Math.hypot(first.to.x - first.from.x, first.to.y - first.from.y)) / 2 - 10} textAnchor="middle">
          {lang === "id" ? `± ${String(hours).replace(".", ",")} jam terbang` : `about ${hours} hours in the air`}
        </text>
      ) : null}
      {unique.map((place) => {
        const spot = spots[place];
        const on = stops[active] === place;
        return (
          <g key={place} className={`route-stop${on ? " is-on" : ""}`}>
            <circle cx={spot.x} cy={spot.y} r={on ? 7 : 4.5} />
            <text x={spot.x} y={spot.side === "top" ? spot.y - 13 : spot.y + 21} textAnchor="middle">
              {t(names[place])}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Daftar paket dengan penyaring, rincian isi paket, dan rute perjalanannya. */
export function Packages() {
  const { t, lang } = useLang();
  const id = lang === "id";
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [openId, setOpenId] = useState("reguler");
  const [day, setDay] = useState(0);
  const today = useMemo(() => todayJakarta(), []);
  const shown = packages.filter((pack) => filter === "all" || pack.kind === filter);
  const open = packages.find((pack) => pack.id === openId) ?? packages[0]!;

  const next = (pack: Package) => upcoming(today).find((item) => item.packageId === pack.id && ["open", "few"].includes(seatStatus(item, today)));

  const pick = (pack: Package) => {
    setOpenId(pack.id);
    setDay(0);
    document.getElementById("rute")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <section className="section paper" id="paket">
      <div className="wrap">
        <header className="head" data-reveal>
          <p className="eyebrow">{id ? "Paket perjalanan" : "Packages"}</p>
          <h2>{id ? <>Tujuh paket, <em>satu standar pendampingan.</em></> : <>Seven packages, <em>one standard of care.</em></>}</h2>
          <p>
            {id
              ? "Harga per orang untuk kamar berempat. Hotel, jarak ke masjid, dan jumlah rombongan tertulis di tiap paket."
              : "Prices are per person in a quad room. Hotels, distance to the mosque and group size are listed on each package."}
          </p>
        </header>

        <div className="chips" role="group" aria-label={id ? "Saring paket" : "Filter packages"} data-reveal>
          {filters.map((item) => (
            <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)}>
              {item === "all" ? (id ? "Semua" : "All") : t(kinds[item])}
            </button>
          ))}
        </div>

        <div className="pack-grid">
          {shown.map((pack) => {
            const departure = next(pack);
            return (
              <article key={pack.id} className={`pack${pack.kind === "haji" ? " is-dark" : ""}${openId === pack.id ? " is-open" : ""}`}>
                <div className="pack-top">
                  <p className="mono">{t(kinds[pack.kind])}</p>
                  {pack.badge ? <span className="pack-badge">{t(pack.badge)}</span> : null}
                </div>
                <h3>{t(pack.name)}</h3>
                <p className="pack-tag">{t(pack.tagline)}</p>
                <dl className="pack-facts">
                  <div>
                    <dt>{id ? "Lama" : "Length"}</dt>
                    <dd>
                      {pack.days} {id ? "hari" : "days"}
                    </dd>
                  </div>
                  <div>
                    <dt>Hotel</dt>
                    <dd>
                      <span className="stars" aria-label={id ? `bintang ${pack.stars}` : `${pack.stars} stars`}>
                        {"★".repeat(pack.stars)}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>{id ? "Ke pelataran" : "To the courtyard"}</dt>
                    <dd>{meters(pack.makkahMeters, lang)}</dd>
                  </div>
                </dl>
                <p className="pack-price">
                  <small>{id ? "mulai" : "from"}</small>
                  {rupiah(pack.price, lang)}
                  <small>{id ? "/ orang" : "/ person"}</small>
                </p>
                <p className="pack-next">
                  {departure
                    ? `${id ? "Berangkat terdekat" : "Next departure"} ${shortDate(departure.date, lang)}`
                    : pack.kind === "haji"
                      ? id
                        ? "Pendaftaran porsi dibuka sepanjang tahun"
                        : "Queue registration is open all year"
                      : id
                        ? "Jadwal berikutnya segera dibuka"
                        : "Next dates opening soon"}
                </p>
                <div className="pack-actions">
                  <a className={`btn btn-small ${pack.kind === "haji" ? "btn-gold" : "btn-dark"}`} href="#biaya" onClick={() => send("cost", { packageId: pack.id, ...(departure ? { departureId: departure.id } : {}) })}>
                    {id ? "Hitung biaya" : "Estimate cost"}
                  </a>
                  <button type="button" className="link" onClick={() => pick(pack)} aria-expanded={openId === pack.id} aria-controls="rute">
                    {id ? "Lihat rute" : "See the route"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <div className="route" id="rute" data-reveal>
          <div className="route-head">
            <div>
              <p className="eyebrow">{id ? "Rute dan isi paket" : "Route and inclusions"}</p>
              <h3>{t(open.name)}</h3>
            </div>
            <p>
              {open.nights.makkah} {id ? "malam di Makkah" : "nights in Makkah"} · {open.nights.madinah} {id ? "malam di Madinah" : "nights in Madinah"}
              {open.nights.other ? ` · ${open.nights.other.nights} ${id ? "malam di" : "nights in"} ${t(open.nights.other.place)}` : ""} · {id ? `rombongan ${open.group} jemaah` : `group of ${open.group}`}
            </p>
          </div>
          <div className="route-body">
            <div className="route-view">
              <RouteMap pack={open} active={day} layout="wide" />
              <RouteMap pack={open} active={day} layout="compact" />
              <ol className="route-days">
                {open.itinerary.map((item, index) => (
                  <li key={`${item.day}-${item.place}`} className={index === day ? "is-on" : ""}>
                    <button type="button" onClick={() => setDay(index)} aria-pressed={index === day}>
                      <span className="mono">
                        {id ? "Hari" : "Day"} {item.day}
                      </span>
                      <b>{t(item.title)}</b>
                      <span className="route-text">{t(item.body)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <div className="route-side">
              <h4 className="mono">{id ? "Sudah termasuk" : "Included"}</h4>
              <ul className="ticks">
                {open.includes.map((item) => (
                  <li key={item.id}>{t(item)}</li>
                ))}
              </ul>
              <p className="route-note">
                {id
                  ? "Belum termasuk: pembuatan paspor, vaksin, kelebihan bagasi, dan keperluan pribadi."
                  : "Not included: passport fees, vaccinations, excess baggage and personal spending."}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
