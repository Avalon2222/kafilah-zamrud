"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Lang, Text } from "@/lib/types";

type LangContext = { lang: Lang; setLang: (lang: Lang) => void; t: (text: Text) => string };

const Context = createContext<LangContext>({ lang: "id", setLang: () => {}, t: (text) => text.id });
const KEY = "kafilah:lang";

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("id");

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("lang");
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(KEY);
    } catch {}
    const initial = param === "en" || param === "id" ? param : stored === "en" || stored === "id" ? stored : null;
    if (initial && initial !== "id") setLangState(initial);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {}
  }, []);

  const value = useMemo(() => ({ lang, setLang, t: (text: Text) => text[lang] }), [lang, setLang]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useLang() {
  return useContext(Context);
}
