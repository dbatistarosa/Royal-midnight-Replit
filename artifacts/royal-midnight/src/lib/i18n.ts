import { useSyncExternalStore } from "react";
import type { Locale } from "date-fns";

/**
 * English / Spanish for the whole site.
 *
 * The English text is the key: `tr("Sign In")`. A sentence with values uses
 * numbered slots: `tr("Call {0}", phone)`. Text with no Spanish entry is shown
 * in English, so a missing translation can never blank out or break a screen.
 *
 * The Spanish text lives in ./locales/es and is only downloaded by people who
 * choose Spanish.
 */
export type Language = "en" | "es";

export interface LanguagePack {
  messages: Record<string, string>;
  /** Server messages that carry values, e.g. "Trip #{0} was cancelled". */
  serverPatterns: Record<string, string>;
  dateLocale: Locale;
}

const STORAGE_KEY = "rm_language";

// Always starts in English: the public pages are built in English and the
// browser's first render has to match them. See initLanguage().
let current: Language = "en";
let chosen = savedLanguage() !== null;
let pack: LanguagePack | null = null;
let patterns: { regex: RegExp; spanish: string }[] = [];
const listeners = new Set<() => void>();

/** The language this device chose before, or null if it never chose. */
export function savedLanguage(): Language | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "en" || value === "es" ? value : null;
  } catch {
    return null;
  }
}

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

/** Install a language pack. Exported for tests. */
export function installPack(next: LanguagePack) {
  pack = next;
  patterns = compilePatterns(next.serverPatterns);
}

/** The API sends this one in Spanish to everybody (api-server lib/compliance.ts). */
const SPANISH_FROM_SERVER: Record<string, string> = {
  "No puedes aceptar viajes porque tienes documentos pendientes por subir.":
    "You can't accept trips because you have documents pending upload.",
};

function translate(language: Language, input: unknown, values: unknown[]): unknown {
  if (typeof input !== "string") return input;
  const text = Object.hasOwn(SPANISH_FROM_SERVER, input) ? SPANISH_FROM_SERVER[input] : input;
  if (language === "en" || !pack) return fill(text, values);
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
  return current === "es" ? pack?.dateLocale : undefined;
}

/**
 * Change the language. Resolves once the new texts are on screen. If the
 * Spanish texts cannot be downloaded the site stays as it is.
 */
export async function setLanguage(next: Language, { remember = true } = {}): Promise<boolean> {
  if (next === "es" && !pack) {
    try {
      installPack((await import("./locales/es")).default);
    } catch {
      return false;
    }
  }
  current = next;
  if (typeof document !== "undefined") document.documentElement.lang = next;
  if (remember) {
    chosen = true;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* Storage may be disabled: the choice lasts until the page closes. */
    }
  }
  listeners.forEach((notify) => notify());
  return true;
}

/** Apply the saved choice when the site opens. */
export async function initLanguage(): Promise<void> {
  if (savedLanguage() === "es") await setLanguage("es", { remember: false });
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, currentLanguage, () => "en");
}

/** False until someone picks a language on this device. */
export function useLanguageChosen(): boolean {
  return useSyncExternalStore(subscribe, () => chosen, () => true);
}

/** Translator for components; they re-render when the language changes. */
export function useTr(): Translate {
  return useLanguage() === "es" ? translateEs : translateEn;
}
