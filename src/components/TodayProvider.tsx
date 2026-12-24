"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { todayJakarta } from "@/lib/format";

const Context = createContext("");

/**
 * Tanggal hari ini (WIB). Halaman dirender sekali saat build, jadi render pertama di browser harus memakai
 * tanggal build yang sama supaya isinya cocok, baru setelah itu diganti ke tanggal hari ini.
 */
export function TodayProvider({ built, children }: { built: string; children: ReactNode }) {
  const [today, setToday] = useState(built);
  useEffect(() => setToday(todayJakarta()), []);
  return <Context.Provider value={today}>{children}</Context.Provider>;
}

export function useToday() {
  return useContext(Context);
}
