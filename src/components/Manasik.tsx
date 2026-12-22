"use client";

import { useEffect, useRef, useState } from "react";
import { manasik } from "@/data/content";
import { useLang } from "./LangProvider";

const ROUNDS = 7;

/** Denah tawaf dari atas: Ka'bah di tengah, tujuh lingkaran terisi satu per satu berlawanan arah jarum jam dari sudut Hajar Aswad. */
function Tawaf({ count }: { count: number }) {
  const { lang } = useLang();
  const id = lang === "id";
  return (
    <figure className="tawaf">
      <svg viewBox="24 24 272 272" role="img" aria-label={id ? `Denah tawaf, putaran ${count} dari ${ROUNDS}` : `Tawaf plan, circuit ${count} of ${ROUNDS}`}>
        {Array.from({ length: ROUNDS }, (_, index) => {
          const r = 66 + index * 9;
          return (
            <g key={r}>
              <circle cx="160" cy="160" r={r} className="tawaf-ring" />
              {/* Dicerminkan supaya garisnya tergambar berlawanan arah jarum jam, mulai dari garis Hajar Aswad. */}
              <circle cx="160" cy="160" r={r} className="tawaf-lap" pathLength={1} strokeDasharray="1 1" strokeDashoffset={index < count ? 0 : 1} transform="rotate(49 160 160) translate(0 320) scale(1 -1)" />
            </g>
          );
        })}
        <path d="M143 131a17 17 0 0 1 34 0" className="tawaf-hijr" />
        <rect x="140" y="137" width="40" height="46" rx="2.5" className="tawaf-kabah" />
        <rect x="140" y="147" width="40" height="5" className="tawaf-band" />
        <path d="M180 156v14" className="tawaf-door" />
        <circle cx="203" cy="163" r="3.6" className="tawaf-maqam" />
        <circle cx="180" cy="183" r="4.6" className="tawaf-stone" />
        <line x1="184" y1="187.6" x2="256" y2="270.4" className="tawaf-start" />
        <g className="tawaf-walker" style={{ transform: `rotate(${-count * 360}deg)` }}>
          <circle cx="249.2" cy="262.6" r="13" className="tawaf-halo" />
          <circle cx="249.2" cy="262.6" r="6.5" />
        </g>
      </svg>
      <figcaption>
        <span className="key is-stone">Hajar Aswad</span>
        <span className="key is-maqam">Maqam Ibrahim</span>
        <span className="key is-hijr">Hijr Ismail</span>
      </figcaption>
    </figure>
  );
}

/** Lintasan sa'i: Shafa di kiri, Marwah di kanan, dengan ruas lampu hijau di antaranya. */
function Sai({ count }: { count: number }) {
  const { lang } = useLang();
  const id = lang === "id";
  const atMarwah = count % 2 === 1;
  return (
    <div className="sai" role="img" aria-label={id ? `Lintasan sa'i, perjalanan ${count} dari ${ROUNDS}` : `Sa'i track, trip ${count} of ${ROUNDS}`}>
      <div className="sai-track">
        <span className="sai-hill is-left">Shafa</span>
        <span className="sai-green" />
        <span className="sai-walker" style={{ left: atMarwah ? "calc(100% - 98px)" : "98px" }} />
        <span className="sai-hill is-right">Marwah</span>
      </div>
      <ol className="sai-count">
        {Array.from({ length: ROUNDS }, (_, index) => (
          <li key={index} className={index < count ? "is-done" : ""}>
            {index + 1}
          </li>
        ))}
      </ol>
      <p className="sai-note">{id ? "Ruas hijau: laki-laki disunnahkan berlari kecil." : "Green stretch: men are encouraged to jog lightly."}</p>
    </div>
  );
}

/** Panduan manasik interaktif: empat tahap umrah, dengan simulasi tawaf dan sa'i yang dihitung per putaran. */
export function Manasik() {
  const { t, lang } = useLang();
  const id = lang === "id";
  const [step, setStep] = useState(0);
  const [tawaf, setTawaf] = useState(0);
  const [sai, setSai] = useState(0);
  const [walking, setWalking] = useState(false);
  const timer = useRef(0);
  const current = manasik[step]!;

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const walk = (kind: "tawaf" | "sai") => {
    if (walking) return;
    const value = kind === "tawaf" ? tawaf : sai;
    if (value >= ROUNDS) return;
    setWalking(true);
    if (kind === "tawaf") setTawaf(value + 1);
    else setSai(value + 1);
    timer.current = window.setTimeout(() => setWalking(false), 1250);
  };

  const done = [true, tawaf >= ROUNDS, sai >= ROUNDS, false];
  const reset = () => {
    setTawaf(0);
    setSai(0);
    setStep(0);
  };

  return (
    <section className="section deep" id="manasik">
      <div className="wrap">
        <header className="head" data-reveal>
          <p className="eyebrow">{id ? "Manasik interaktif" : "Interactive manasik"}</p>
          <h2>{id ? <>Kenali urutannya <em>sebelum berangkat.</em></> : <>Know the sequence <em>before you go.</em></>}</h2>
          <p>
            {id
              ? "Empat tahap umrah dalam gambaran umum. Coba hitung tujuh putaran tawaf dan tujuh perjalanan sa'i di sini. Bacaan lengkap dan rincian hukumnya disampaikan pembimbing saat manasik."
              : "The four stages of umrah in outline. Count the seven circuits of tawaf and seven trips of sa'i here. The full recitations and rulings are covered by your guide at manasik."}
          </p>
        </header>

        <div className="manasik" data-reveal>
          <ol className="manasik-steps" role="tablist" aria-label={id ? "Tahap umrah" : "Stages of umrah"}>
            {manasik.map((item, index) => (
              <li key={item.id}>
                <button type="button" role="tab" aria-selected={step === index} className={step === index ? "is-on" : ""} onClick={() => setStep(index)}>
                  <span className="mono">0{index + 1}</span>
                  <b>{t(item.name)}</b>
                  <small>{t(item.short)}</small>
                </button>
              </li>
            ))}
          </ol>

          <div className="manasik-stage" role="tabpanel">
            <div className="manasik-visual">
              {current.id === "ihram" ? (
                <div className="ihram">
                  <p className="arabic" lang="ar" dir="rtl">
                    لَبَّيْكَ اللَّهُمَّ لَبَّيْكَ
                  </p>
                  <p className="ihram-latin">Labbaik Allahumma labbaik</p>
                  <div className="ihram-line">
                    <span>Jakarta</span>
                    <i />
                    <b>{id ? "Miqat Yalamlam" : "Miqat Yalamlam"}</b>
                    <i />
                    <span>Jeddah</span>
                  </div>
                  <p className="ihram-note">{id ? "Niat diucapkan di pesawat, sekitar 20 menit sebelum mendarat." : "The intention is made on board, about 20 minutes before landing."}</p>
                </div>
              ) : null}
              {current.id === "tawaf" ? (
                <>
                  <Tawaf count={tawaf} />
                  <div className="counter">
                    <p>
                      <b>{tawaf}</b> / {ROUNDS} {id ? "putaran" : "circuits"}
                    </p>
                    <button type="button" className="btn btn-gold" onClick={() => walk("tawaf")} disabled={walking || tawaf >= ROUNDS}>
                      {tawaf >= ROUNDS ? (id ? "Tawaf selesai" : "Tawaf complete") : tawaf === 0 ? (id ? "Mulai dari Hajar Aswad" : "Start at the Black Stone") : id ? "Putaran berikutnya" : "Next circuit"}
                    </button>
                  </div>
                </>
              ) : null}
              {current.id === "sai" ? (
                <>
                  <Sai count={sai} />
                  <div className="counter">
                    <p>
                      <b>{sai}</b> / {ROUNDS} {id ? "perjalanan" : "trips"} · {Math.round(sai * 394)} m
                    </p>
                    <button type="button" className="btn btn-gold" onClick={() => walk("sai")} disabled={walking || sai >= ROUNDS}>
                      {sai >= ROUNDS ? (id ? "Sa'i selesai di Marwah" : "Sa'i ends at Marwah") : sai % 2 === 0 ? (id ? "Jalan ke Marwah" : "Walk to Marwah") : id ? "Kembali ke Shafa" : "Back to Safa"}
                    </button>
                  </div>
                </>
              ) : null}
              {current.id === "tahallul" ? (
                <div className="tahallul">
                  <svg viewBox="0 0 120 120" aria-hidden="true">
                    <circle cx="60" cy="60" r="54" className="tahallul-ring" />
                    <path d="M36 62l16 16 32-36" className={`tahallul-tick${done[1] && done[2] ? " is-on" : ""}`} />
                  </svg>
                  <p>
                    {done[1] && done[2]
                      ? id
                        ? "Tawaf dan sa'i sudah genap. Dengan tahallul, rangkaian umrah selesai."
                        : "Tawaf and sa'i are complete. With tahallul, the umrah is done."
                      : id
                        ? `Selesaikan dulu tawaf (${tawaf}/7) dan sa'i (${sai}/7) pada simulasi sebelumnya.`
                        : `Finish tawaf (${tawaf}/7) and sa'i (${sai}/7) in the earlier steps first.`}
                  </p>
                  {tawaf || sai ? (
                    <button type="button" className="link" onClick={reset}>
                      {id ? "Ulangi dari awal" : "Start again"}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="manasik-text">
              <p className="mono">
                {id ? "Tahap" : "Stage"} 0{step + 1} / 04
              </p>
              <h3>{t(current.name)}</h3>
              <p>{t(current.body)}</p>
              <ul className="ticks is-gold">
                {current.points.map((point) => (
                  <li key={point.id}>{t(point)}</li>
                ))}
              </ul>
              <div className="manasik-nav">
                <button type="button" className="btn btn-ghost btn-small" onClick={() => setStep((value) => Math.max(0, value - 1))} disabled={step === 0}>
                  {id ? "Sebelumnya" : "Back"}
                </button>
                <button type="button" className="btn btn-ghost btn-small" onClick={() => setStep((value) => Math.min(manasik.length - 1, value + 1))} disabled={step === manasik.length - 1}>
                  {id ? "Berikutnya" : "Next"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
