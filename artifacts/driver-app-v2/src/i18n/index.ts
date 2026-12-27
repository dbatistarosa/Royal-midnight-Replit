import { useSyncExternalStore } from "react";
import type { Locale } from "date-fns";
import * as SecureStore from "expo-secure-store";
import spanish from "./es";

/**
 * English / Spanish for the driver app. Same rules as the website's
 * lib/i18n.ts: the English text is the key, and a missing translation is shown
 * in English. The Spanish texts ship inside the app so they work offline.
 */
export type Language = "en" | "es";

export interface LanguagePack {
  messages: Record<string, string>;
  /** Server messages that carry values, e.g. "Trip #{0} was cancelled". */
  serverPatterns: Record<string, string>;
  dateLocale: Locale;
}

const STORAGE_KEY = "rm_language";

let current: Language = "en";
let chosen = false;
const pack: LanguagePack = spanish;
const patterns = compilePatterns(spanish.serverPatterns);
const listeners = new Set<() => void>();

function fill(template: string, values: unknown[]): string {
  if (values.length === 0) return template;
  return template.replace(/\{(\d+)\}/g, (slot, index) => {
    if (Number(index) >= values.length) return slot;
    const value = values[Number(index)];
    // What React shows for these inside JSX: nothing.
    return value === null || value === undefined || typeof value === "boolean" ? "" : String(value);
  });
}

function compilePatterns(source: Record<string, string>) {
  return Object.entries(source).map(([english, spanish]) => ({
    regex: new RegExp(
      `^${english
        .split(/\{\d+\}/)
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("([\\s\\S]+?)")}$`,
    ),
    spanish,
  }));
}

/** The API sends this one in Spanish to everybody (api-server lib/compliance.ts). */
const SPANISH_FROM_SERVER: Record<string, string> = {
  "No puedes aceptar viajes porque tienes documentos pendientes por subir.":
    "You can't accept trips because you have documents pending upload.",
};

function translate(language: Language, input: unknown, values: unknown[]): unknown {
  if (typeof input !== "string") return input;
  const text = Object.hasOwn(SPANISH_FROM_SERVER, input) ? SPANISH_FROM_SERVER[input] : input;
  if (language === "en") return fill(text, values);
  // Spaces around the text belong to the layout, not to the message.
  const key = text.trim();
  if (!key) return text;
  const start = text.indexOf(key);
  const wrap = (translated: string) => text.slice(0, start) + translated + text.slice(start + key.length);
  if (Object.hasOwn(pack.messages, key)) return wrap(fill(pack.messages[key], values));
  if (values.length === 0) {
    for (const { regex, spanish } of patterns) {
      const match = regex.exec(key);
      if (match) return wrap(fill(spanish, match.slice(1)));
    }
  }
  return fill(text, values);
}

export interface Translate {
  (text: string, ...values: unknown[]): string;
  /** Null, undefined and React nodes come back untouched. */
  <T>(text: T, ...values: unknown[]): T;
}

const translateEn = ((text: unknown, ...values: unknown[]) => translate("en", text, values)) as Translate;
const translateEs = ((text: unknown, ...values: unknown[]) => translate("es", text, values)) as Translate;

/** For code outside React components. Components must use useTr(). */
export const tr = ((text: unknown, ...values: unknown[]) => translate(current, text, values)) as Translate;

export function currentLanguage(): Language {
  return current;
}

/** Locale for toLocaleDateString() and Intl. Money stays in US format. */
export function dateLocaleCode(): "en-US" | "es-US" {
  return current === "es" ? "es-US" : "en-US";
}

export function dateFnsLocale(): Locale | undefined {
  return current === "es" ? pack.dateLocale : undefined;
}

/** Change the language now and remember it on this phone. */
export function setLanguage(next: Language) {
  current = next;
  chosen = true;
  listeners.forEach((notify) => notify());
  // Not saved: the app asks again the next time it opens.
  SecureStore.setItemAsync(STORAGE_KEY, next).catch(() => {});
}

/** Read the saved choice before the first screen. */
export async function initLanguage(): Promise<void> {
  try {
    const saved = await SecureStore.getItemAsync(STORAGE_KEY);
    if (saved === "en" || saved === "es") {
      current = saved;
      chosen = true;
      listeners.forEach((notify) => notify());
    }
  } catch {
    /* Unreadable storage: ask again. */
  }
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, currentLanguage);
}

/** False until the driver picks a language on this phone. */
export function useLanguageChosen(): boolean {
  return useSyncExternalStore(subscribe, () => chosen);
}

/** Translator for components; they re-render when the language changes. */
export function useTr(): Translate {
  return useLanguage() === "es" ? translateEs : translateEn;
}
