"use client";

import { useEffect, useState } from "react";
import { packages } from "@/data/packages";
import { fullAddress, site } from "@/data/site";
import type { Text } from "@/lib/types";
import { useLang } from "./LangProvider";

const nav: { href: string; label: Text }[] = [
  { href: "#paket", label: { id: "Paket", en: "Packages" } },
  { href: "#jadwal", label: { id: "Jadwal", en: "Schedule" } },
  { href: "#biaya", label: { id: "Biaya", en: "Cost" } },
  { href: "#manasik", label: { id: "Manasik", en: "Manasik" } },
  { href: "#lacak", label: { id: "Lacak", en: "Track" } },
  { href: "#tanya", label: { id: "Tanya jawab", en: "FAQ" } },
];

/** Fotografer semua foto di situs ini, urut dari adegan pertama sampai bagian bawah halaman. */
const photographers = [
  "Aalo Lens",
  "Paul Cuoco",
  "Artturi Jalli",
  "Jorgen Hendriksen",
  "Solstice Hannan",
  "Benoît Deschasaux",
  "undeadleigh",
  "Nellie Adamyan",
  "Etienne Jong",
  "Vansh Singh",
  "Paws and Prints",
  "Emmanuel Appiah",
  "Jerry Zhang",
  "Jacek Jakubowski",
  "Ben Latif",
  "yzn",
  "Mseesquare Shahiq",
  "Sulthan Auliya",
  "tasnim umar",
  "Ali Kazal",
  "Hushaan",
];

/** Bintang delapan dengan permata segi delapan: lambang yang sama dengan papan nama di adegan kantor. */
export function Mark() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 6L38.6 16 50.4 13.6 48 25.4 58 32 48 38.6 50.4 50.4 38.6 48 32 58 25.4 48 13.6 50.4 16 38.6 6 32 16 25.4 13.6 13.6 25.4 16Z" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M27 20h10l7 7v10l-7 7H27l-7-7V27z" fill="var(--emerald)" stroke="var(--gold-2)" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M27 20l5 12 5-12M20 27l12 5-12 5M44 27l-12 5 12 5M27 44l5-12 5 12" fill="none" stroke="var(--gold-2)" strokeWidth="0.9" opacity="0.7" />
    </svg>
  );
}

function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div className="lang" role="group" aria-label={lang === "id" ? "Bahasa" : "Language"}>
      <button type="button" aria-pressed={lang === "id"} onClick={() => setLang("id")}>
        ID
      </button>
      <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>
        EN
      </button>
    </div>
  );
}

export function Header() {
  const { t, lang } = useLang();
  const id = lang === "id";
  const [open, setOpen] = useState(false);
  const [away, setAway] = useState(false);
  const [solid, setSolid] = useState(false);
  const [active, setActive] = useState("");

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const now = window.scrollY;
      // Kepala halaman menyingkir saat scroll turun supaya tidak menutupi adegan, lalu kembali saat scroll naik.
      if (Math.abs(now - last) > 6) setAway(now > last && now > 240);
      const film = document.getElementById("beranda");
      setSolid(Boolean(film) && now > film!.offsetTop + film!.offsetHeight - 120);
      last = now;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const targets = nav.map((item) => document.querySelector(item.href)).filter((node): node is Element => Boolean(node));
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(`#${entry.target.id}`);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    targets.forEach((target) => watcher.observe(target));
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    document.documentElement.style.overflow = open ? "hidden" : "";
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("keydown", close);
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <header className={`top${away && !open ? " is-away" : ""}${solid || open ? " is-solid" : ""}`}>
        {site.official ? null : (
          <p className="concept">
            {id ? "Proyek konsep oleh" : "A concept project by"}{" "}
            <a href={site.studio.url} target="_blank" rel="noopener">
              {site.studio.name}
            </a>
            <span> · {id ? "nama, harga, dan jadwal adalah data contoh" : "names, prices and dates are sample data"}</span>
          </p>
        )}
        <div className="top-bar">
          <a className="brand" href="#beranda" onClick={() => setOpen(false)}>
            <Mark />
            <span>
              {site.name}
              <small>{t(site.tagline)}</small>
            </span>
          </a>
          <nav className="top-nav" aria-label={id ? "Navigasi utama" : "Main navigation"}>
            {nav.map((item) => (
              <a key={item.href} href={item.href} aria-current={active === item.href ? "true" : undefined}>
                {t(item.label)}
              </a>
            ))}
          </nav>
          <LangSwitch />
          <a className="btn btn-gold btn-small top-cta" href="#daftar">
            {id ? "Daftar" : "Register"}
          </a>
          <button type="button" className="menu-btn" aria-expanded={open} aria-controls="menu-sheet" aria-label="Menu" onClick={() => setOpen((value) => !value)}>
            <span />
          </button>
        </div>
      </header>
      <div className={`sheet${open ? " is-open" : ""}`} id="menu-sheet" aria-hidden={!open}>
        {nav.map((item, index) => (
          <a key={item.href} href={item.href} tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
            <span>0{index + 1}</span>
            {t(item.label)}
          </a>
        ))}
        <a className="btn btn-gold" href="#daftar" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
          {id ? "Daftar sekarang" : "Register now"}
        </a>
      </div>
    </>
  );
}

export function Footer() {
  const { t, lang } = useLang();
  const id = lang === "id";
  return (
    <footer className="foot">
      <div className="wrap foot-grid">
        <div className="foot-brand">
          <a className="brand" href="#beranda">
            <Mark />
            <span>
              {site.name}
              <small>{t(site.tagline)}</small>
            </span>
          </a>
          <p>
            {id
              ? "Penyelenggara perjalanan umrah dan haji khusus. Satu tim mendampingi sejak pendaftaran sampai jemaah kembali ke rumah."
              : "An umrah and special-hajj operator. One team stays with you from registration until you are back home."}
          </p>
          <p className="foot-licence">
            {site.licence.ppiu[lang]} · {site.licence.pihk[lang]}
          </p>
        </div>
        <div>
          <h3 className="mono">{id ? "Paket" : "Packages"}</h3>
          <ul>
            {packages.map((pack) => (
              <li key={pack.id}>
                <a href="#paket">{t(pack.name)}</a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mono">{id ? "Jelajahi" : "Explore"}</h3>
          <ul>
            {nav.slice(1).map((item) => (
              <li key={item.href}>
                <a href={item.href}>{t(item.label)}</a>
              </li>
            ))}
            <li>
              <a href="#persiapan">{id ? "Persiapan" : "Preparation"}</a>
            </li>
            <li>
              <a href="#daftar">{id ? "Daftar" : "Register"}</a>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="mono">{id ? "Kantor" : "Office"}</h3>
          <ul>
            <li>{fullAddress}</li>
            <li>{t(site.hours)}</li>
            <li>
              {site.phoneLabel} · {site.email}
            </li>
          </ul>
        </div>
      </div>
      <div className="wrap foot-base">
        <p>
          © 2026 {site.name}. {site.official ? (id ? "Situs oleh" : "Website by") : id ? "Proyek konsep oleh" : "A concept project by"}{" "}
          <a href={site.studio.url} target="_blank" rel="noopener">
            {site.studio.name}
          </a>
          .{site.official ? "" : id ? " Nama perusahaan, nomor izin, harga, jadwal, dan testimoni adalah data contoh." : " The company, licence numbers, prices, dates and testimonials are sample data."}
        </p>
        <p>
          {id ? "Foto" : "Photos"}: {photographers.join(", ")} / Unsplash.{" "}
          {id ? "Pesawat di adegan terbang adalah model tiga dimensi, bukan foto." : "The aircraft in the flight scenes is a 3D model, not a photograph."}
        </p>
      </div>
    </footer>
  );
}
