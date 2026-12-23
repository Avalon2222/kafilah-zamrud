import { packages } from "../../data/packages.ts";
import { todayJakarta } from "../format.ts";
import type { Lang } from "../types.ts";
import { facts, systemPrompt } from "./knowledge.ts";
import type { Room } from "../price.ts";
import { asksPlan, cardText, cleanBrief, costCard, isReady } from "./plan.ts";
import { addonReply, sections } from "./quick.ts";
import { askMissing, asksCost, briefFromTurns, costIntro, engineAnswer, localAnswer } from "./reply.ts";
import type { Answer, Turn } from "./reply.ts";

const API_URL = process.env.CHAT_API_URL || "https://api.groq.com/openai/v1/chat/completions";

/** Dicoba berurutan. Kuota dihitung per model, jadi tiap model menambah kapasitas. */
const MODELS: { id: string; extra: Record<string, unknown> }[] = [
  { id: "openai/gpt-oss-120b", extra: { reasoning_effort: "low" } },
  { id: "openai/gpt-oss-20b", extra: { reasoning_effort: "low" } },
  { id: "qwen/qwen3.8-27b", extra: { reasoning_effort: "none" } },
];

const DEADLINE_MS = 20_000;
const PER_CALL_MS = 11_000;

const replySchema = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "section", "brief", "code"],
  properties: {
    reply: { type: "string" },
    section: { type: "string", enum: ["", ...sections] },
    brief: {
      type: "object",
      additionalProperties: false,
      required: ["pack", "room"],
      properties: {
        pack: { type: "string", enum: ["", ...packages.map((pack) => pack.id)] },
        room: { type: "string", enum: ["", "quad", "triple", "double"] },
      },
    },
    code: { type: "string" },
  },
} as const;

/** Semua nominal rupiah di sebuah teks: "Rp31,9 juta", "228 juta", "Rp74.200.000", "Rp7.5 million". */
export function amountsIn(text: string): number[] {
  const found: number[] = [];
  const pattern = /(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(miliar|milyar|billion|bn|juta|jt|million|mio|ribu|rb|thousand)(?![a-z])|rp\.?\s*(\d{1,3}(?:[.,]\d{3})+|\d+)/gi;
  for (const match of text.matchAll(pattern)) {
    if (match[3]) {
      found.push(Number(match[3].replace(/[.,]/g, "")));
      continue;
    }
    const raw = match[1]!;
    const value = /^\d{1,3}([.,]\d{3})+$/.test(raw) ? Number(raw.replace(/[.,]/g, "")) : Number(raw.replace(",", "."));
    const unit = match[2]!.toLowerCase();
    const scale = /^(miliar|milyar|billion|bn)$/.test(unit) ? 1e9 : /^(juta|jt|million|mio)$/.test(unit) ? 1e6 : 1e3;
    found.push(value * scale);
  }
  return found;
}

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * 0.011;

/** Id paket yang ikut tertulis, misalnya "(id thaif)" atau "[zamrud]". */
const packIds = new RegExp(`\\s*[([](id\\s+)?(${packages.map((pack) => pack.id).join("|")})[)\\]]`, "gi");

/** Rapikan gaya tulis model: tanpa markdown, tanpa id paket, persen tanpa spasi, tanda hubung biasa. */
function tidy(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(packIds, "")
    .replace(/\*\*|^#+\s*/gm, "")
    .replace(/[\u2010\u2011\u2013\u2014]/g, "-")
    .replace(/(\d)[ \u00a0\u202f]+%/g, "$1%")
    .replace(/\n{2,}/g, "\n")
    .trim()
    .slice(0, 1200);
}

const promisesCard = /kartu (biaya|rincian|lacak)|(cost|tracking|price) card/i;
/** Kalimat yang mengumumkan rincian, padahal rinciannya tidak ikut tertulis. */
const announces = /\b(berikut|ini|here (is|are)|below)\b[^.!?]*\b(rincian|biaya|harga|hitungan|cost|price|breakdown|quote)\b/i;
const asksPrice = /harga|biaya|berapa|tarif|price|cost|how much/i;
const unsure = /belum tahu|tidak tahu|belum ada informasi|don['’]t know|do not know|no information/i;
/** Model tidak boleh memutuskan hukum ibadah. */
const rules = /\b(hukumnya|tidak sah|batal umrah|wajib membayar dam|haram hukumnya|is (not )?permissible|is invalid)\b/i;
/** Model juga tidak boleh menjamin keselamatan atau kesehatan jemaah. */
const guarantees = /\b(pasti|tentu|sangat|dijamin|sepenuhnya|dengan) aman\b|\baman sepenuhnya\b|100% aman|\b(perfectly|completely|totally|absolutely|entirely|very) safe\b|\bsafely\b/i;
/** Pengunjung menyebut isi kamar, jadi tebakan kamar dari model boleh dipakai. */
const mentionsRoom = /kamar|sekamar|rooms?\b|double|twin|triple|quad/i;
/** Sebutan isi kamar di kalimat pengantar, untuk dicocokkan dengan kartu. */
const roomWords: Record<Room, RegExp> = {
  quad: /kamar (ber)?empat|quad/i,
  triple: /kamar (ber)?tiga|triple/i,
  double: /kamar (ber)?dua|double|twin/i,
};

/**
 * Memeriksa keluaran model. Null berarti jawabannya tidak layak tampil.
 * Kartu dan semua hitungan selalu berasal dari mesin; model hanya menulis kalimat pengantar
 * dan membantu memahami paket yang tidak terbaca pola.
 */
export function readModelReply(content: string, turns: Turn[], lang: Lang, today: string = todayJakarta()): Answer | null {
  let parsed: { reply?: unknown; section?: unknown; brief?: unknown; code?: unknown };
  try {
    parsed = JSON.parse(content);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed.reply !== "string") return null;
  const text = tidy(parsed.reply);
  if (!text || rules.test(text) || guarantees.test(text)) return null;

  const last = turns.at(-1)?.text ?? "";
  const userText = turns.filter((turn) => turn.role === "user").map((turn) => turn.text).join("\n");
  const engine = engineAnswer(turns, lang, today);
  // Jawaban mesin tanpa kartu (anggaran, jadwal, kode tidak dikenal) dipakai apa adanya.
  if (engine && !engine.card) return engine;
  let card = engine?.card;

  if (!card && asksCost(last)) {
    // Tebakan model hanya melengkapi paket dan kamar yang belum terbaca pola.
    const said = briefFromTurns(turns);
    const guess = cleanBrief(parsed.brief);
    const brief = { ...said, pack: said.pack ?? guess.pack, room: said.room ?? (mentionsRoom.test(last) ? guess.room : undefined) };
    if (isReady(brief)) card = costCard(brief, lang, today, { plan: asksPlan(last) });
  }
  if (!card) {
    // Model menjanjikan kartu yang tidak ada, atau menyerah padahal tinggal menanyakan paketnya.
    const ask = askMissing(turns, lang);
    if (promisesCard.test(text)) return ask;
    if (ask && unsure.test(text)) return ask;
    if (announces.test(text) && amountsIn(text).length === 0) return ask ?? localAnswer(turns, lang, today);
  }

  // Harga layanan tambahan ada di data, jadi jawaban tanpa angka diganti daftar harganya.
  const extras = card ? null : addonReply(last, lang);
  if (extras && asksPrice.test(last) && amountsIn(text).length === 0) return extras;

  const known = [...amountsIn(facts(today)), ...amountsIn(userText), ...(card ? amountsIn(cardText(card)) : [])];
  if (amountsIn(text).some((amount) => !known.some((item) => near(item, amount)))) return null;

  const section = sections.find((item) => item === parsed.section);
  if (card?.action.type === "cost") {
    // "Berdua" sering dibaca model sebagai isi kamar. Kalau pengantarnya menyebut kamar yang berbeda dari kartu, pengantar baku yang dipakai.
    const room = card.action.input.room;
    const clash = (Object.keys(roomWords) as Room[]).some((item) => item !== room && roomWords[item].test(text));
    return { text: clash ? (engine?.text ?? costIntro(lang)) : text, card, section: "biaya" };
  }
  if (card) return { text, card, section: card.action.type === "track" ? "lacak" : "biaya" };
  return { text, ...(section ? { section } : {}) };
}

/** Model yang kena batas kuota diistirahatkan sampai batasnya pulih. */
const restingUntil = new Map<string, number>();

/** Satu permintaan per pesan. Kalau semua model gagal, jawaban lokal yang dipakai. */
export async function answer(turns: Turn[], lang: Lang, key: string | undefined): Promise<Answer & { mode: "ai" | "quick" }> {
  const log: string[] = [];
  const today = todayJakarta();
  // Yang sudah dijawab mesin tanpa kartu tidak memerlukan model bahasa.
  const engine = engineAnswer(turns, lang, today);
  if (engine && !engine.card) {
    console.log("[chat] quick engine");
    return { mode: "quick", ...engine };
  }
  const deadline = Date.now() + DEADLINE_MS;
  const messages = [{ role: "system", content: systemPrompt(lang, today) }, ...turns.map((turn) => ({ role: turn.role, content: turn.text }))];

  for (const model of key ? MODELS : []) {
    const remaining = deadline - Date.now();
    if (remaining < 1500) break;
    if ((restingUntil.get(model.id) ?? 0) > Date.now()) {
      log.push(`${model.id}=resting`);
      continue;
    }
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: model.id,
          temperature: 0.3,
          max_completion_tokens: 700,
          messages,
          response_format: { type: "json_schema", json_schema: { name: "kafilah_reply", strict: true, schema: replySchema } },
          ...model.extra,
        }),
        signal: AbortSignal.timeout(Math.min(PER_CALL_MS, remaining)),
      });
      if (!response.ok) {
        log.push(`${model.id}=${response.status}`);
        if (response.status === 429) restingUntil.set(model.id, Date.now() + Math.min(60, Math.max(5, Number(response.headers.get("retry-after")) || 20)) * 1000);
        if (response.status === 401 || response.status === 403) break;
        continue;
      }
      const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
      const result = readModelReply(data.choices?.[0]?.message?.content ?? "", turns, lang, today);
      log.push(`${model.id}=${result ? "ok" : "rejected"}`);
      if (result) {
        console.log(`[chat] ai ${log.join(" ")}`);
        return { mode: "ai", ...result };
      }
    } catch (error) {
      log.push(`${model.id}=${error instanceof Error ? error.name : "error"}`);
    }
  }
  console.log(`[chat] quick ${log.join(" ")}`);
  return { mode: "quick", ...localAnswer(turns, lang, today) };
}
