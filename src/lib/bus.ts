import type { QuoteInput } from "./price.ts";

/** Pesan antarbagian halaman: obrolan mengisi kalkulator, kalkulator mengisi formulir pendaftaran, dan seterusnya. */
type Events = {
  cost: Partial<QuoteInput> & { departureId?: string };
  track: string;
  register: Partial<QuoteInput> & { departureId?: string };
  chat: { ask?: string };
};

export function send<K extends keyof Events>(name: K, detail: Events[K]): void {
  window.dispatchEvent(new CustomEvent(`kafilah:${name}`, { detail }));
}

export function listen<K extends keyof Events>(name: K, handler: (detail: Events[K]) => void): () => void {
  const wrapped = (event: Event) => handler((event as CustomEvent<Events[K]>).detail);
  window.addEventListener(`kafilah:${name}`, wrapped);
  return () => window.removeEventListener(`kafilah:${name}`, wrapped);
}
