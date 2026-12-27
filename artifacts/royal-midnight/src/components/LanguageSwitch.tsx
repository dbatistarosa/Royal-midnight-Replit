import { Languages } from "lucide-react";
import { setLanguage, useLanguage, useLanguageChosen, useTr, type Language } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Each language is written in itself, so nobody has to read the other one. */
const OPTIONS: { code: Language; name: string }[] = [
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
];

/** One tap to the other language, for the site header. */
export function LanguageButton({ className }: { className?: string }) {
  const other = useLanguage() === "es" ? OPTIONS[0]! : OPTIONS[1]!;
  return (
    <button
      type="button"
      lang={other.code}
      aria-label={other.code === "es" ? "Cambiar a español" : "Switch to English"}
      onClick={() => void setLanguage(other.code)}
      className={cn(
        "flex items-center justify-center gap-1.5 h-11 text-sm tracking-wider text-gray-300 hover:text-white transition-colors",
        className,
      )}
    >
      <Languages className="w-4 h-4 hidden sm:block" aria-hidden="true" />
      {other.code.toUpperCase()}
    </button>
  );
}

/** Both languages side by side, for the portals' menu. */
export function LanguageSelector({ className }: { className?: string }) {
  const language = useLanguage();
  return (
    <div role="group" aria-label="Language / Idioma" className={cn("flex border border-border", className)}>
      {OPTIONS.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={language === code}
          onClick={() => void setLanguage(code)}
          className={cn(
            "flex-1 min-h-[44px] px-3 text-sm transition-colors",
            language === code ? "bg-primary text-black font-medium" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/** Asked once per device, the first time someone opens a portal. */
export function LanguagePrompt() {
  const chosen = useLanguageChosen();
  if (chosen) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="language-prompt-title"
      className="fixed inset-0 z-[300] bg-black/85 flex items-center justify-center p-6"
    >
      <div className="w-full max-w-sm bg-card border border-border p-8 text-center">
        <Languages className="w-8 h-8 text-primary mx-auto mb-4" aria-hidden="true" />
        <h2 id="language-prompt-title" className="font-serif text-2xl mb-1">Choose your language</h2>
        <p lang="es" className="font-serif text-2xl text-primary mb-6">Elija su idioma</p>
        <div className="space-y-3">
          {OPTIONS.map(({ code, name }, i) => (
            <button
              key={code}
              type="button"
              lang={code}
              autoFocus={i === 0}
              onClick={() => void setLanguage(code)}
              className="w-full min-h-[48px] border border-primary/50 text-foreground hover:bg-primary hover:text-black transition-colors"
            >
              {name}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-6">
          You can change it later from the menu.
          <br />
          <span lang="es">Puede cambiarlo después desde el menú.</span>
        </p>
      </div>
    </div>
  );
}

/** On legal pages in Spanish: which version counts, and a way to read it. */
export function LegalTranslationNote() {
  const tr = useTr();
  if (useLanguage() !== "es") return null;
  return (
    <div className="border border-primary/40 bg-primary/5 p-4 mb-8 text-sm">
      <p className="text-foreground">{tr("This translation is for your convenience. The English version is the one that governs.")}</p>
      <button type="button" onClick={() => void setLanguage("en")} className="mt-2 min-h-[44px] text-primary underline">
        {tr("Read it in English")}
      </button>
    </div>
  );
}
