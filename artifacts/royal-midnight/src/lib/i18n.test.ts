import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import ts from "typescript";
import { setLanguage, tr } from "./i18n";
import { format } from "./formatDate";
import webMessages from "./locales/es.json";
import webPatterns from "./locales/es.server.json";
import appMessages from "../../../driver-app-v2/src/i18n/es.json";
import appPatterns from "../../../driver-app-v2/src/i18n/es.server.json";

const ARTIFACTS = resolve(__dirname, "../../..");

function sourceFiles(directory: string): string[] {
  return readdirSync(resolve(ARTIFACTS, directory), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
    .map((file) => resolve(ARTIFACTS, directory, file));
}

/** Every text written as tr("…"). */
function translatedTexts(directories: string[]): Map<string, string> {
  const texts = new Map<string, string>();
  for (const file of directories.flatMap(sourceFiles)) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "tr") {
        const text = node.arguments[0];
        if (text && ts.isStringLiteralLike(text) && text.text.trim()) texts.set(text.text.trim(), file);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return texts;
}

const slots = (text: string) => new Set(text.match(/\{\d+\}/g) ?? []);

describe.each([
  ["website", ["royal-midnight/src"], webMessages as Record<string, string>, webPatterns as Record<string, string>],
  ["driver app", ["driver-app-v2/app", "driver-app-v2/src"], appMessages as Record<string, string>, appPatterns as Record<string, string>],
])("Spanish texts of the %s", (_name, directories, messages, patterns) => {
  it("covers every tr() text", () => {
    const missing = [...translatedTexts(directories)].filter(([text]) => !Object.hasOwn(messages, text));
    expect(missing).toEqual([]);
  });

  it("never uses a value slot the English text does not have", () => {
    const wrong = Object.entries({ ...messages, ...patterns }).filter(([english, spanish]) =>
      [...slots(spanish)].some((slot) => !slots(english).has(slot)));
    expect(wrong).toEqual([]);
  });

  it("only drops a slot that was an English word ending", () => {
    const wrong = Object.entries({ ...messages, ...patterns }).filter(([english, spanish]) =>
      [...slots(english)].some((slot) => !slots(spanish).has(slot) && !new RegExp(`\\w${slot.replace(/[{}]/g, "\\$&")}`).test(english)));
    expect(wrong).toEqual([]);
  });
});

it("lets every component re-render when the language changes", () => {
  // tr() imported directly does not re-render; components need useTr().
  const direct = sourceFiles("royal-midnight/src")
    .filter((file) => file.endsWith(".tsx") && !file.endsWith("ErrorBoundary.tsx"))
    .filter((file) => {
      const source = readFileSync(file, "utf8");
      return /\btr\(/.test(source) && !source.includes("useTr");
    });
  expect(direct).toEqual([]);
});

it("never loads a translated text into an edit form", () => {
  // The form is saved back, so the Spanish text would replace the original.
  const wrong = [...sourceFiles("royal-midnight/src"), ...sourceFiles("driver-app-v2/src")].filter((file) =>
    [...readFileSync(file, "utf8").matchAll(/\bset\w*Form\(\{[\s\S]*?\}\)/g)].some(([call]) => /\btr\(/.test(call)),
  );
  expect(wrong).toEqual([]);
});

describe("tr", () => {
  afterEach(() => setLanguage("en", { remember: false }));

  it("shows English as written", () => {
    expect(tr("Call {0}", "555")).toBe("Call 555");
  });

  it("shows Spanish, keeps the spaces around a text and falls back to English", async () => {
    await setLanguage("es", { remember: false });
    expect(tr("Call {0}", "555")).toBe("Llamar al 555");
    expect(tr("Sign In ")).toBe("Iniciar sesión ");
    expect(tr("A text nobody translated")).toBe("A text nobody translated");
    expect(tr(null)).toBeNull();
  });

  it("translates server messages that carry values", async () => {
    await setLanguage("es", { remember: false });
    expect(tr("Bookings require at least 2 hours advance notice. Please select a later time."))
      .toBe("Las reservas requieren al menos 2 horas de anticipación. Elija una hora más tarde.");
  });

  it("shows the Spanish-only server message in the chosen language", async () => {
    const fromServer = "No puedes aceptar viajes porque tienes documentos pendientes por subir.";
    expect(tr(fromServer)).toBe("You can't accept trips because you have documents pending upload.");
    await setLanguage("es", { remember: false });
    expect(tr(fromServer)).toBe("No puede aceptar viajes porque tiene documentos pendientes por subir.");
  });

  it("writes dates in the chosen language", async () => {
    const date = new Date(2026, 11, 27, 15, 5);
    expect(format(date, "MMMM d, yyyy")).toBe("December 27, 2026");
    await setLanguage("es", { remember: false });
    expect(format(date, "MMMM d, yyyy")).toBe("27 de diciembre de 2026");
  });
});
