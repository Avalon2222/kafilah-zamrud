"use client";

import { useEffect, useRef, useState } from "react";
import { site } from "@/data/site";
import { listen, send } from "@/lib/bus";
import type { Section } from "@/lib/chat/quick";
import { localAnswer } from "@/lib/chat/reply";
import type { Answer } from "@/lib/chat/reply";
import type { Text } from "@/lib/types";
import { Mark } from "./Chrome";
import { useLang } from "./LangProvider";

type Message = Answer & { role: "user" | "assistant" };

const sectionNames: Record<Section, Text> = {
  paket: { id: "Lihat paket", en: "See packages" },
  jadwal: { id: "Lihat jadwal", en: "See the schedule" },
  biaya: { id: "Buka kalkulator", en: "Open the calculator" },
  manasik: { id: "Buka panduan manasik", en: "Open the manasik guide" },
  persiapan: { id: "Lihat daftar persiapan", en: "See the checklist" },
  lacak: { id: "Buka lacak pendaftaran", en: "Open tracking" },
  legal: { id: "Lihat legalitas", en: "See licensing" },
  tanya: { id: "Lihat tanya jawab", en: "See the FAQ" },
  daftar: { id: "Buka formulir pendaftaran", en: "Open the registration form" },
};

const starters: Text[] = [
  { id: "Umrah reguler untuk 2 orang, kamar berdua", en: "Regular umrah for 2, double room" },
  { id: "Budget 35 juta per orang dapat paket apa?", en: "Which package fits 35 million per person?" },
  { id: "Jadwal umrah Ramadhan", en: "Ramadan umrah dates" },
  { id: "Cek pendaftaran KZ-2611", en: "Check registration KZ-2611" },
];

/** Tombol obrolan di pojok kanan bawah. Jawaban dihitung dari data yang sama dengan halaman ini. */
export function Chat() {
  const { lang } = useLang();
  const id = lang === "id";
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const state = useRef({ messages, busy, lang });
  state.current = { messages, busy, lang };

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, busy, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus({ preventScroll: true });
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  const ask = async (raw: string) => {
    const now = state.current;
    const text = raw.trim().slice(0, 600);
    if (!text || now.busy) return;
    const turns = [...now.messages, { role: "user" as const, text }];
    setMessages(turns);
    setDraft("");
    setBusy(true);
    let answer: Message;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lang: now.lang, turns: turns.map((turn) => ({ role: turn.role, text: turn.text })) }),
      });
      if (!response.ok) throw new Error(String(response.status));
      const data = (await response.json()) as Answer;
      answer = { role: "assistant", text: data.text, section: data.section, card: data.card };
    } catch {
      // Server tidak terjangkau: jawabannya dihitung langsung di browser.
      answer = { role: "assistant", ...localAnswer(turns, now.lang) };
    }
    setMessages([...turns, answer]);
    setBusy(false);
  };

  // Tombol lain di halaman (adegan penutup, tanya jawab) bisa membuka obrolan lewat atribut data-open-chat.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = (event.target as Element | null)?.closest?.("[data-open-chat]");
      if (!target) return;
      event.preventDefault();
      setOpen(true);
    };
    document.addEventListener("click", onClick);
    const stop = listen("chat", (detail) => {
      setOpen(true);
      if (detail.ask) void ask(detail.ask);
    });
    return () => {
      document.removeEventListener("click", onClick);
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={`chat${open ? " chat-open" : ""}`}>
      {open ? (
        <div className="chat-panel" role="dialog" aria-label={id ? `Tanya ${site.assistant}` : `Ask ${site.assistant}`}>
          <header>
            <span className="chat-avatar" aria-hidden="true">
              <Mark />
            </span>
            <div>
              <b>{site.assistant}</b>
              <small>{id ? `Asisten ${site.name} · menjawab dari data di halaman ini` : `${site.name} assistant · answers from the data on this page`}</small>
            </div>
            <button type="button" aria-label={id ? "Tutup obrolan" : "Close chat"} onClick={() => setOpen(false)}>
              ×
            </button>
          </header>
          <div className="chat-log" ref={logRef} aria-live="polite">
            <div className="bubble bubble-bot">
              <p>
                {id
                  ? `Assalamualaikum, saya ${site.assistant}. Sebutkan paket dan jumlah jemaah untuk hitungan biaya, tanyakan jadwal, atau tulis kode lacak untuk melihat status pendaftaran.`
                  : `Assalamualaikum, I am ${site.assistant}. Tell me a package and the number of pilgrims for a cost, ask about dates, or type a tracking code to see a registration.`}
              </p>
            </div>
            {messages.length === 0 ? (
              <div className="chat-starters">
                {starters.map((starter) => (
                  <button key={starter.id} type="button" onClick={() => void ask(starter[lang])}>
                    {starter[lang]}
                  </button>
                ))}
              </div>
            ) : null}
            {messages.map((message, index) => (
              <div key={index} className={`bubble bubble-${message.role === "user" ? "user" : "bot"}`}>
                {message.text.split("\n").map((line, lineIndex) => (
                  <p key={lineIndex}>{line}</p>
                ))}
                {message.card ? (
                  <div className="chat-card">
                    <small>{message.card.title}</small>
                    <strong>{message.card.headline}</strong>
                    {message.card.meter !== undefined ? (
                      <span className="meter">
                        <i style={{ width: `${message.card.meter}%` }} />
                      </span>
                    ) : null}
                    <ul>
                      {message.card.lines.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                    <a
                      className="btn btn-gold btn-small"
                      href={message.card.action.type === "cost" ? "#biaya" : "#lacak"}
                      onClick={() => {
                        const action = message.card!.action;
                        if (action.type === "cost") send("cost", { ...action.input, ...(action.departureId ? { departureId: action.departureId } : {}) });
                        else send("track", action.code);
                        setOpen(false);
                      }}
                    >
                      {message.card.action.type === "cost" ? (id ? "Buka di kalkulator" : "Open in the calculator") : id ? "Buka status lengkap" : "Open the full status"}
                    </a>
                  </div>
                ) : message.section && message.role === "assistant" ? (
                  <a className="chat-link" href={`#${message.section}`} onClick={() => setOpen(false)}>
                    {sectionNames[message.section][lang]} →
                  </a>
                ) : null}
              </div>
            ))}
            {busy ? (
              <div className="bubble bubble-bot bubble-wait" aria-label={id ? "Sedang mengetik" : "Typing"}>
                <i />
                <i />
                <i />
              </div>
            ) : null}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void ask(draft);
            }}
          >
            <input ref={inputRef} value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={600} placeholder={id ? "Tulis pertanyaan" : "Type a question"} aria-label={id ? "Pertanyaan" : "Question"} enterKeyHint="send" />
            <button type="submit" disabled={busy || !draft.trim()} aria-label={id ? "Kirim" : "Send"}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </form>
          <p className="chat-foot">{id ? "Soal hukum ibadah dijawab pembimbing, bukan asisten ini." : "Questions on religious rulings go to our guides, not this assistant."}</p>
        </div>
      ) : null}
      <button type="button" className="chat-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 5h16v11H10l-6 4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </svg>
        <span>{open ? (id ? "Tutup" : "Close") : id ? `Tanya ${site.assistant}` : `Ask ${site.assistant}`}</span>
      </button>
    </div>
  );
}
