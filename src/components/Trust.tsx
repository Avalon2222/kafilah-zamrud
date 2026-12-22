"use client";

import { pasti, voices } from "@/data/content";
import { useLang } from "./LangProvider";

const photos = [
  { src: "/media/madinah.webp", alt: { id: "Payung pelataran Masjid Nabawi di Madinah", en: "The courtyard canopies of the Prophet's Mosque in Madinah" }, label: { id: "Madinah", en: "Madinah" } },
  { src: "/media/pelataran.webp", alt: { id: "Pelataran Masjidil Haram menjelang senja", en: "The Grand Mosque courtyard at dusk" }, label: { id: "Makkah, senja", en: "Makkah, dusk" } },
  { src: "/media/malam.webp", alt: { id: "Ka'bah pada malam hari", en: "The Kaaba at night" }, label: { id: "Makkah, malam", en: "Makkah, night" } },
  { src: "/media/serambi.webp", alt: { id: "Jemaah berjalan di serambi masjid", en: "Pilgrims walking through a mosque colonnade" }, label: { id: "Serambi", en: "Colonnade" } },
];

/** Legalitas: Lima Pasti Umrah, lalu testimoni dan foto suasana. */
export function Trust() {
  const { t, lang } = useLang();
  const id = lang === "id";
  return (
    <section className="section paper" id="legal">
      <div className="wrap">
        <header className="head" data-reveal>
          <p className="eyebrow">{id ? "Legalitas dan keamanan" : "Licensing and safety"}</p>
          <h2>{id ? <>Lima hal yang <em>pasti</em> sebelum Anda membayar.</> : <>Five things made <em>certain</em> before you pay.</>}</h2>
          <p>
            {id
              ? "Pemerintah menganjurkan calon jemaah memeriksa lima hal ini, dikenal sebagai Lima Pasti Umrah. Beginilah cara kami menjawabnya."
              : "The government advises pilgrims to check these five points, known as the Five Certainties of Umrah. Here is how we answer each one."}
          </p>
        </header>

        <ol className="pasti">
          {pasti.map((item, index) => (
            <li key={item.title.id} data-reveal style={{ "--delay": `${index * 0.06}s` } as React.CSSProperties}>
              <span className="pasti-no">{index + 1}</span>
              <h3>{t(item.title)}</h3>
              <p>{t(item.body)}</p>
              <p className="pasti-proof">{t(item.proof)}</p>
            </li>
          ))}
        </ol>

        <div className="gallery" data-reveal>
          {photos.map((photo) => (
            <figure key={photo.src}>
              <img src={photo.src} alt={t(photo.alt)} loading="lazy" decoding="async" />
              <figcaption className="mono">{t(photo.label)}</figcaption>
            </figure>
          ))}
        </div>

        <div className="voices">
          {voices.map((voice, index) => (
            <figure key={voice.name} className="voice" data-reveal style={{ "--delay": `${index * 0.08}s` } as React.CSSProperties}>
              <blockquote>{t(voice.text)}</blockquote>
              <figcaption>
                <b>{voice.name}</b>
                <span>{t(voice.from)}</span>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="voices-note">{id ? "Testimoni di atas adalah contoh untuk keperluan demo." : "The testimonials above are samples for this demo."}</p>
      </div>
    </section>
  );
}
