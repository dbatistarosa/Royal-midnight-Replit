import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Download, Smartphone, ShieldCheck } from "lucide-react";
import { PageSeo } from "@/components/PageSeo";
import { Button } from "@/components/ui/button";
import { API_BASE } from "@/lib/constants";
import { useTr } from "@/lib/i18n";

/**
 * Chauffeur app download page.
 *
 * The Android app is distributed as an APK outside the Play Store for now, so
 * the download URL is an admin setting (driver_app_android_link, edited in Admin → Driver App) rather than a
 * constant: publishing a new build means pasting a new link there,
 * with no redeploy. Only https URLs are rendered, so a mistyped or
 * malicious value can never become a javascript: link.
 */

export const DRIVER_APP_URL_KEY = "driver_app_android_link";

export function safeDownloadUrl(value: string | undefined | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function useDriverAppUrl(): { url: string | null; loading: boolean } {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/settings/public`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((data: Record<string, string>) => {
        if (!cancelled) setUrl(safeDownloadUrl(data[DRIVER_APP_URL_KEY]));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return { url, loading };
}

const STEPS = [
  "Tap “Download for Android” on your phone. If Google Drive opens, tap the download icon.",
  "Open the downloaded file (Royal Midnight Driver .apk) from your notifications or the Files app.",
  "If Android asks, allow your browser or Files app to “Install unknown apps”, then go back and tap Install.",
  "Open the app and sign in with the email and password of your approved chauffeur account.",
  "Allow location and notifications so you can receive ride offers and share your position during trips.",
];

export default function DriverApp() {
  const tr = useTr();
  const { url, loading } = useDriverAppUrl();

  return (
    <div className="py-24 min-h-screen">
      <PageSeo
        title={tr("Chauffeur App for Android")}
        description={tr("Download the Royal Midnight chauffeur app for Android to receive ride offers, manage trips and track your earnings.")}
        path="/driver-app"
      />
      <div className="container mx-auto max-w-3xl px-4">
        <div className="flex items-center gap-3 mb-4">
          <Smartphone className="w-8 h-8 text-primary" />
          <h1 className="font-serif text-4xl md:text-5xl">{tr("Chauffeur App")}</h1>
        </div>
        <p className="text-muted-foreground mb-10">
          {tr("Receive ride offers, accept trips, follow the route and track your earnings. The app is for approved Royal Midnight chauffeurs — new chauffeurs should ")}
          <Link href="/driver/onboarding" className="text-primary underline underline-offset-2">
            {tr("apply first")}
          </Link>
          .
        </p>

        <div className="bg-card border border-border rounded-lg p-6 mb-8">
          <h2 className="font-serif text-2xl mb-2">{tr("Android")}</h2>
          {loading ? (
            <p className="text-sm text-muted-foreground">{tr("Loading download link…")}</p>
          ) : url ? (
            <>
              <Button asChild size="lg" className="bg-primary text-black hover:bg-primary/90 w-full sm:w-auto">
                <a href={url} target="_blank" rel="noopener noreferrer">
                  <Download className="w-5 h-5 mr-2" />{tr(" Download for Android")}
                </a>
              </Button>
              <p className="text-xs text-muted-foreground mt-3">
                {tr("Installing a newer version over the old one keeps you signed in.")}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {tr("The download link is not available right now. Please contact dispatch to receive the app.")}
            </p>
          )}
        </div>

        <div className="bg-card border border-border rounded-lg p-6 mb-8">
          <h2 className="font-serif text-2xl mb-4">{tr("How to install")}</h2>
          <ol className="list-decimal pl-5 space-y-3 text-muted-foreground text-sm">
            {STEPS.map((step) => (
              <li key={step}>{tr(step)}</li>
            ))}
          </ol>
          <p className="flex items-start gap-2 text-xs text-muted-foreground mt-5">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            {tr("Only install the app from this page. Royal Midnight will never send you the app from another website.")}
          </p>
        </div>

        <div className="bg-card border border-border rounded-lg p-6">
          <h2 className="font-serif text-2xl mb-2 flex items-center gap-2">
            <Smartphone className="w-5 h-5" />{tr(" iPhone")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {tr("The iPhone version is coming soon. In the meantime, iPhone chauffeurs can manage their account from the ")}
            <Link href="/driver/dashboard" className="text-primary underline underline-offset-2">
              {tr("chauffeur dashboard")}
            </Link>{tr(" on this website.")}
          </p>
        </div>
      </div>
    </div>
  );
}
