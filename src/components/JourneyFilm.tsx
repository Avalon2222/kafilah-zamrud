"use client";

import { useRef } from "react";
import type { ReelSources } from "@/scene/reel";
import { actAt, caption, clamp01, flight, flightLog, gate, lerp, shots, smooth, solo, span, wipe } from "@/scene/timeline";
import { useJourney } from "@/scene/useJourney";
import type { AirSources } from "@/scene/useJourney";
import { distances } from "@/lib/geo";
import type { Text } from "@/lib/types";
import { useLang } from "./LangProvider";

const film = (name: string, wide: number, tall: number) => ({
  wide: { src: `/media/film/${name}-lebar.webp`, aspect: wide },
  tall: { src: `/media/film/${name}-tegak.webp`, aspect: tall },
});
const both = (src: string, aspect: number) => ({ wide: { src, aspect }, tall: { src, aspect } });

/** Semua gambar film adalah foto asli. Tiap adegan punya potongan lebar untuk laptop dan tegak untuk ponsel. */
const sources: ReelSources = {
  kantor: both("/media/kantor.webp", 2880 / 1620),
  bandara: both("/media/bandara.webp", 2880 / 1620),
  lepas: film("lepas", 2880 / 1920, 1440 / 2160),
  awan: film("awan", 2880 / 2169, 1215 / 2160),
  senja: film("senja", 2880 / 1973, 1441 / 2160),
  darat: film("darat", 2880 / 1920, 1213 / 2160),
  makkah: film("makkah", 2560 / 2995, 1440 / 2160),
  gerbang: film("gerbang", 2560 / 3482, 1440 / 2560),
  kabah: film("kabah", 2560 / 1920, 1051 / 2592),
};

/**
 * Adegan terbang digambar langsung: pesawat tiga dimensi di atas foto langit asli. Foto langit punya
 * potongan lebar dan potongan persegi untuk ponsel; foto padang dipakai sama untuk keduanya.
 */
const sky = (shape: "lebar" | "tegak") => ({
  padang: "/media/film/langit-padang.webp",
  lautan: `/media/film/langit-lautan-${shape}.webp`,
  emas: `/media/film/langit-emas-${shape}.webp`,
  magrib: `/media/film/langit-magrib-${shape}.webp`,
});
const air: AirSources = {
  skin: "/media/film/pesawat-badan.webp",
  atlas: "/media/film/pesawat-lembar.webp",
  small: { skin: "/media/film/pesawat-badan-kecil.webp", atlas: "/media/film/pesawat-lembar-kecil.webp" },
  occlusion: "/media/film/pesawat-oklusi.bin",
  plates: { wide: sky("lebar"), tall: sky("tegak") },
};

const copy = {
  eyebrow: { id: "Umrah · Haji Khusus · Sejak 2009", en: "Umrah · Special Hajj · Since 2009" },
  titleA: { id: "Dari niat di hati,", en: "From a quiet intention," },
  titleB: { id: "sampai ke Baitullah.", en: "all the way to the Kaaba." },
  lead: {
    id: "Satu tim mendampingi sejak pendaftaran, manasik, penerbangan, sampai ibadah Anda selesai. Biaya, jadwal, dan hotel jelas sejak awal.",
    en: "One team stays with you from registration and manasik to the flight and the last rite. Costs, dates and hotels are clear from the start.",
  },
  packages: { id: "Lihat paket", en: "See packages" },
  cost: { id: "Hitung biaya", en: "Estimate the cost" },
  hint: { id: "Scroll untuk memulai perjalanan", en: "Scroll to begin the journey" },
  toKaaba: { id: "Jarak ke Ka'bah", en: "To the Kaaba" },
  skip: { id: "Lewati animasi", en: "Skip the animation" },
  regTitle: { id: "Pendaftaran", en: "Registration" },
  pass: { id: "Kartu naik pesawat", en: "Boarding pass" },
  pilgrim: { id: "Jemaah", en: "Pilgrim" },
  you: { id: "Anda", en: "You" },
  gate: { id: "Gerbang", en: "Gate" },
  seat: { id: "Kursi", en: "Seat" },
  group: { id: "Rombongan", en: "Group" },
  departures: { id: "Keberangkatan", en: "Departures" },
  altitude: { id: "Ketinggian", en: "Altitude" },
  speed: { id: "Kecepatan", en: "Speed" },
  remaining: { id: "Sisa jarak", en: "Remaining" },
  feet: { id: "kaki", en: "ft" },
  talbiyah: { id: "Aku datang memenuhi panggilan-Mu, ya Allah.", en: "Here I am, O Allah, here I am." },
  finalEyebrow: { id: "05 / Makkah", en: "05 / Makkah" },
  finalTitle: { id: "Sampai di Baitullah.", en: "You have arrived." },
  finalBody: {
    id: "Sisanya biar kami yang jaga: hotel dekat pelataran, pembimbing, makan, dan kesehatan Anda selama di Tanah Suci.",
    en: "We look after the rest: a hotel close to the courtyard, your guide, meals and your health for the whole stay.",
  },
  choose: { id: "Pilih paket", en: "Choose a package" },
  ask: { id: "Tanya Safa", en: "Ask Safa" },
} satisfies Record<string, Text>;

const steps: Text[] = [
  { id: "Daftar", en: "Register" },
  { id: "Bandara", en: "Airport" },
  { id: "Terbang", en: "Flight" },
  { id: "Mendarat", en: "Landing" },
  { id: "Makkah", en: "Makkah" },
];

const checks: Text[] = [
  { id: "Paket dan jadwal dipilih", en: "Package and date chosen" },
  { id: "Uang muka diterima", en: "Deposit received" },
  { id: "Paspor dan dokumen lengkap", en: "Passport and documents complete" },
  { id: "Visa terbit", en: "Visa issued" },
];

/** Keterangan tampil selama fotonya utuh di layar; pitanya dihitung dari rentang foto di timeline. */
type Note = { band: string; tag: Text; title: Text; body: Text; side?: "right"; /** Adegan terbang yang ditemani kartu ini. */ air?: string };
const notes: Note[] = [
  {
    band: "0.048,0.066,0.121,0.138",
    tag: { id: "01 / Daftar", en: "01 / Register" },
    title: { id: "Mulai dari kantor, atau dari rumah.", en: "Start at our office, or from home." },
    body: {
      id: "Konsultasi paket, pilih jadwal, lalu daftar. Dokumen dan pembayaran bisa dipantau dari ponsel.",
      en: "Talk through the packages, pick a date and register. Documents and payments can be tracked from your phone.",
    },
  },
  {
    band: caption("bandara"),
    tag: { id: "02 / Bandara", en: "02 / Airport" },
    title: { id: "Kumpul di bandara, kami yang urus.", en: "Meet at the airport, we handle the rest." },
    body: {
      id: "Tim handling menyambut di terminal, mengurus bagasi dan check-in rombongan sampai semua naik pesawat.",
      en: "Our handling team meets you at the terminal and takes care of baggage and group check-in until everyone is on board.",
    },
  },
  {
    band: caption("lepas"),
    air: "lepas",
    side: "right",
    tag: { id: "03 / Terbang", en: "03 / Flight" },
    title: { id: "Lepas landas menuju Tanah Suci.", en: "Wheels up for the Holy Land." },
    body: { id: "Penerbangan langsung Jakarta ke Jeddah, sekitar 9 jam 40 menit.", en: "A direct flight from Jakarta to Jeddah, about 9 hours 40 minutes." },
  },
  {
    band: caption("awan"),
    air: "awan",
    side: "right",
    tag: { id: "03 / Terbang", en: "03 / Flight" },
    title: { id: "Pembimbing ikut satu pesawat.", en: "Your guide flies with you." },
    body: {
      id: "Makan, waktu salat, dan kebutuhan lansia diatur sejak dari kabin. Tidak ada jemaah yang berjalan sendiri.",
      en: "Meals, prayer times and care for the elderly are arranged from the cabin. Nobody travels alone.",
    },
  },
  {
    band: caption("senja"),
    air: "senja",
    tag: { id: "Miqat", en: "Miqat" },
    title: { id: "Melintasi miqat Yalamlam.", en: "Crossing the miqat at Yalamlam." },
    body: {
      id: "Menjelang Jeddah, pembimbing memandu niat ihram dari dalam kabin. Talbiyah mulai dilantunkan.",
      en: "Shortly before Jeddah, your guide leads the intention for ihram from the cabin. The talbiyah begins.",
    },
  },
  {
    band: caption("darat"),
    air: "darat",
    tag: { id: "04 / Mendarat", en: "04 / Landing" },
    title: { id: "Mendarat di Jeddah saat senja.", en: "Touching down in Jeddah at dusk." },
    body: {
      id: "Tim kami di Arab Saudi menjemput di bandara. Dari sini bus melaju ke Makkah, sekitar satu setengah jam.",
      en: "Our Saudi team meets you at arrivals. From here the coach heads for Makkah, about an hour and a half away.",
    },
  },
  {
    band: caption("makkah"),
    tag: { id: "05 / Makkah", en: "05 / Makkah" },
    title: { id: "Malam itu juga, Makkah menyambut.", en: "That same night, Makkah welcomes you." },
    body: {
      id: "Bus berhenti di hotel dekat pelataran. Setelah istirahat sebentar, rombongan berangkat umrah bersama pembimbing.",
      en: "The coach stops at a hotel close to the courtyard. After a short rest, the group sets out for umrah with the guide.",
    },
  },
];

/** Panel penerbangan tampil dari foto lepas landas utuh sampai pesawat mendarat. */
const hud = [solo("lepas")[0] + 0.007, solo("lepas")[0] + 0.026, solo("darat")[1] - 0.017, solo("darat")[1] - 0.003].map((value) => value.toFixed(3)).join(",");

const BOARD = ["12:40", "JEDDAH", "JED", "07", "BOARDING"];
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const clock = (minutes: number) => {
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}.${String(total % 60).padStart(2, "0")}`;
};

export function JourneyFilm() {
  const { t, lang } = useLang();
  const wrap = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const plane = useRef<HTMLCanvasElement>(null);
  const route = useRef<SVGPathElement>(null);
  const langRef = useRef(lang);
  langRef.current = lang;
  const seen = useRef<Record<string, string>>({});

  const { ready, failed } = useJourney({
    root: wrap,
    canvas,
    sources,
    air: { canvas: plane, sources: air },
    frame: ({ p, width, air: animated }) => {
      const root = wrap.current;
      if (!root) return;
      const speak = langRef.current;
      const number = new Intl.NumberFormat(speak === "id" ? "id-ID" : "en-US");
      const write = (name: string, value: string) => {
        if (seen.current[name] === value) return;
        seen.current[name] = value;
        const node = root.querySelector<HTMLElement>(`[data-hud="${name}"]`);
        if (node) node.textContent = value;
      };
      const { flown, altitude, speed } = flightLog(p, animated);

      // Rel perjalanan: babak aktif dan jarak ke Ka'bah.
      const act = actAt(p);
      if (seen.current.act !== `${act}`) {
        seen.current.act = `${act}`;
        root.querySelectorAll<HTMLElement>("[data-step]").forEach((node, index) => {
          node.classList.toggle("is-on", index === act);
          node.classList.toggle("is-done", index < act);
        });
      }
      write("act", `0${act + 1} / ${steps[act]![speak]}`);
      const bar = root.querySelector<HTMLElement>('[data-hud="bar"]');
      if (bar) bar.style.transform = `scaleX(${p.toFixed(4)})`;
      // Terbang sampai Jeddah, naik bus ke Makkah, lalu berjalan dari pelataran sampai di depan Ka'bah.
      let km: number = distances.kantorKeKabah;
      if (p >= flight[0]) km = lerp(distances.kantorKeKabah, distances.jeddahKeMakkah, flown);
      if (p >= flight[1]) km = lerp(distances.jeddahKeMakkah, 0.8, smooth(span(p, flight[1], solo("makkah")[0] + 0.012)));
      if (p >= shots.gerbang[0]) km = lerp(0.8, 0, smooth(span(p, shots.gerbang[0], shots.gerbang[1])));
      write("km", km >= 1 ? `${number.format(Math.round(km))} km` : `${Math.round((km * 1000) / 10) * 10} m`);

      // Daftar periksa pendaftaran tercentang satu per satu.
      const ticked = Math.floor(span(p, 0.066, 0.118) * 4.4);
      if (seen.current.ticked !== `${ticked}`) {
        seen.current.ticked = `${ticked}`;
        root.querySelectorAll<HTMLElement>("[data-check]").forEach((node, index) => node.classList.toggle("is-on", index < ticked));
      }

      // Kartu naik pesawat ikut tepi perpindahan adegan.
      const pass = root.querySelector<HTMLElement>('[data-hud="pass"]');
      if (pass) {
        const edge = 1 - smooth(span(p, wipe[0], wipe[1]));
        pass.style.transform = `translate3d(${(edge * width).toFixed(1)}px, 0, 0)`;
      }

      // Papan keberangkatan: huruf berputar sampai berhenti di tempatnya.
      const settle = span(p, 0.21, 0.25);
      const tick = Math.floor(p * 2600);
      BOARD.forEach((word, row) => {
        let shown = "";
        for (let i = 0; i < word.length; i++) {
          const at = (row * 0.16 + i * 0.035) / 1.1;
          shown += settle > at + 0.12 || word[i] === ":" ? word[i] : GLYPHS[(tick + row * 7 + i * 13) % GLYPHS.length];
        }
        write(`board-${row}`, shown);
      });

      // Panel penerbangan.
      if (p > flight[0] && p < flight[1] + 0.012) {
        write("alt", `${number.format(Math.round(altitude / 100) * 100)} ${copy.feet[speak]}`);
        write("speed", `${number.format(Math.round(speed / 10) * 10)} km/j`.replace("km/j", speak === "id" ? "km/jam" : "km/h"));
        write("left", `${number.format(Math.round((distances.terbang * (1 - flown)) / 10) * 10)} km`);
        const minutes = flown * 580;
        write("time-cgk", `${clock(12 * 60 + 40 + minutes)} WIB`);
        write("time-jed", `${clock(8 * 60 + 40 + minutes)} AST`);
        const path = route.current;
        const dot = root.querySelector<SVGGElement>('[data-hud="dot"]');
        if (path && dot) {
          const total = path.getTotalLength();
          const at = path.getPointAtLength(total * flown);
          const ahead = path.getPointAtLength(Math.min(total, total * flown + 1));
          const angle = (Math.atan2(ahead.y - at.y, ahead.x - at.x) * 180) / Math.PI;
          dot.setAttribute("transform", `translate(${at.x.toFixed(2)} ${at.y.toFixed(2)}) rotate(${angle.toFixed(1)})`);
          const trail = root.querySelector<SVGPathElement>('[data-hud="trail"]');
          if (trail) trail.style.strokeDashoffset = String(clamp01(1 - flown));
        }
      }
    },
  });

  return (
    <section className="film" ref={wrap} id="beranda" aria-label={`${t(copy.titleA)} ${t(copy.titleB)}`}>
      <div className={`film-stage${ready ? " is-ready" : ""}${failed ? " is-flat" : ""}`}>
        <canvas ref={canvas} className="film-canvas" aria-hidden="true" />
        <canvas ref={plane} className="film-air" aria-hidden="true" />
        <div className="film-shade" aria-hidden="true" />

        <div className="film-safe">
          <div className="film-veil" data-band="-1,-0.5,0.022,0.05" aria-hidden="true" />
          <div className="film-title" data-band="-1,-0.5,0.008,0.028">
            <p className="eyebrow">{t(copy.eyebrow)}</p>
            <h1>
              {t(copy.titleA)} <em>{t(copy.titleB)}</em>
            </h1>
            <p className="film-lead">{t(copy.lead)}</p>
            <div className="film-actions">
              <a className="btn btn-gold" href="#paket">
                {t(copy.packages)}
              </a>
              <a className="btn btn-ghost" href="#biaya">
                {t(copy.cost)}
              </a>
            </div>
          </div>

          <div className="film-hint" data-band="-1,-0.5,0.004,0.018" aria-hidden="true">
            <span className="film-hint-line" />
            {t(copy.hint)}
          </div>

          {notes.map((note) => (
            <div className={`film-note${note.side ? " is-right" : ""}`} key={note.band} data-band={note.band} data-air={note.air}>
              <p className="mono">{t(note.tag)}</p>
              <h2>{t(note.title)}</h2>
              <p>{t(note.body)}</p>
            </div>
          ))}

          <div className="film-card film-reg" data-band="0.055,0.074,0.121,0.138" aria-hidden="true">
            <p className="mono">
              {t(copy.regTitle)} · KZ-2611
            </p>
            <ul>
              {checks.map((item) => (
                <li key={item.id} data-check>
                  <i />
                  {t(item)}
                </li>
              ))}
            </ul>
          </div>

          <div className="film-card film-board" data-band="0.193,0.21,0.263,0.278" aria-hidden="true">
            <p className="mono">{t(copy.departures)}</p>
            <div className="board-row">
              <span data-hud="board-0">12:40</span>
              <span data-hud="board-1">JEDDAH</span>
              <span data-hud="board-2">JED</span>
            </div>
            <div className="board-row is-small">
              <span>
                {t(copy.gate)} <b data-hud="board-3">07</b>
              </span>
              <span className="board-status" data-hud="board-4">
                BOARDING
              </span>
            </div>
          </div>

          <div className="film-flight" data-band={hud} data-air="panel" aria-hidden="true">
            <svg className="flight-route" viewBox="0 0 320 96">
              <path className="route-base" d="M286 74 Q 160 -18 34 32" />
              <path className="route-trail" data-hud="trail" d="M286 74 Q 160 -18 34 32" pathLength={1} ref={route} />
              <circle cx="286" cy="74" r="3.2" />
              <circle cx="34" cy="32" r="3.2" />
              <text x="286" y="90" textAnchor="middle">
                CGK
              </text>
              <text x="34" y="48" textAnchor="middle">
                JED
              </text>
              <g data-hud="dot" transform="translate(286 74)">
                <path className="route-plane" d="M7 0 L-4 -1.3 L-6.5 -5.5 L-8.3 -5.5 L-6.6 -1.2 L-9.5 -0.9 L-10.6 -2.8 L-11.8 -2.8 L-11 0 L-11.8 2.8 L-10.6 2.8 L-9.5 0.9 L-6.6 1.2 L-8.3 5.5 L-6.5 5.5 L-4 1.3 Z" />
              </g>
            </svg>
            <dl>
              <div>
                <dt>{t(copy.altitude)}</dt>
                <dd data-hud="alt">0</dd>
              </div>
              <div>
                <dt>{t(copy.speed)}</dt>
                <dd data-hud="speed">0</dd>
              </div>
              <div>
                <dt>{t(copy.remaining)}</dt>
                <dd data-hud="left">0</dd>
              </div>
              <div>
                <dt>Jakarta</dt>
                <dd data-hud="time-cgk">12.40 WIB</dd>
              </div>
              <div>
                <dt>Jeddah</dt>
                <dd data-hud="time-jed">08.40 AST</dd>
              </div>
            </dl>
          </div>

          <div className="film-talbiyah" data-band={gate.talbiyah.join(",")}>
            <p className="arabic" lang="ar" dir="rtl">
              لَبَّيْكَ اللَّهُمَّ لَبَّيْكَ
            </p>
            <p className="talbiyah-latin">Labbaik Allahumma labbaik.</p>
            <p className="talbiyah-mean">{t(copy.talbiyah)}</p>
          </div>

          <div className="film-floor" data-band="0.96,0.977,2,3" aria-hidden="true" />
          <div className="film-final" data-band="0.966,0.984,2,3">
            <p className="mono">{t(copy.finalEyebrow)}</p>
            <h2>{t(copy.finalTitle)}</h2>
            <p>{t(copy.finalBody)}</p>
            <div className="film-actions">
              <a className="btn btn-gold" href="#paket">
                {t(copy.choose)}
              </a>
              <a className="btn btn-ghost" href="#tanya" data-open-chat>
                {t(copy.ask)}
              </a>
            </div>
          </div>

          <div className="film-rail" data-band="0.028,0.046,0.957,0.974" aria-hidden="true">
            <ol className="rail-steps">
              {steps.map((step, index) => (
                <li key={step.id} data-step={index}>
                  <span>0{index + 1}</span>
                  {t(step)}
                </li>
              ))}
            </ol>
            <div className="rail-meter">
              <div className="rail-row">
                <span data-hud="act">01 / {t(steps[0]!)}</span>
                <span>
                  {t(copy.toKaaba)} <b data-hud="km">7.917 km</b>
                </span>
              </div>
              <div className="rail-bar">
                <i data-hud="bar" />
              </div>
            </div>
          </div>
        </div>

        <div className="film-pass" data-band="0.134,0.141,0.182,0.19" aria-hidden="true">
          <div className="pass-edge" data-hud="pass">
            <div className="pass-card">
              <div className="pass-main">
                <p className="mono">{t(copy.pass)}</p>
                <p className="pass-route">
                  CGK <span>→</span> JED
                </p>
                <dl>
                  <div>
                    <dt>{t(copy.pilgrim)}</dt>
                    <dd>{t(copy.you)}</dd>
                  </div>
                  <div>
                    <dt>{t(copy.gate)}</dt>
                    <dd>07</dd>
                  </div>
                  <div>
                    <dt>{t(copy.seat)}</dt>
                    <dd>24A</dd>
                  </div>
                </dl>
              </div>
              <div className="pass-stub">
                <p className="mono">{t(copy.group)}</p>
                <p className="pass-code">KZ-2611</p>
                <i className="pass-bars" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <a className="film-skip" href="#paket">
        {t(copy.skip)}
      </a>
    </section>
  );
}
