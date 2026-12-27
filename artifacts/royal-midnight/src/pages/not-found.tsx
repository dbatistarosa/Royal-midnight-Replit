import { Link } from "wouter";
import { PageSeo } from "@/components/PageSeo";
import { Button } from "@/components/ui/button";
import { useTr } from "@/lib/i18n";

export default function NotFound() {
  const tr = useTr();
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-black">
      <PageSeo title={tr("Page not found")} description={tr("This page does not exist or has moved.")} noIndex />
      <div className="text-center px-6 max-w-md">
        <p className="text-primary uppercase tracking-widest text-xs mb-6 font-medium">{tr("404 — Page Not Found")}</p>
        <h1 className="text-5xl md:text-7xl font-serif text-white mb-6">{tr("Lost?")}</h1>
        <p className="text-gray-400 text-sm leading-relaxed mb-10">
          {tr("The page you're looking for doesn't exist or has been moved. Let us guide you back.")}
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Button asChild className="bg-primary text-black hover:bg-primary/90 font-medium uppercase tracking-widest text-xs px-10 py-6 rounded-none w-full sm:w-auto">
            <Link href="/">
              {tr("Return Home")}
            </Link>
          </Button>
          <Button asChild variant="outline" className="border-white/20 text-white hover:bg-white hover:text-black font-medium uppercase tracking-widest text-xs px-10 py-6 rounded-none w-full sm:w-auto">
            <Link href="/book">
              {tr("Reserve a Ride")}
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
