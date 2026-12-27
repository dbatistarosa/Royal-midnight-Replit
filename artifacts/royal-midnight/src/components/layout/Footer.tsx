import logo from "@/assets/logo.webp";
import { Link } from "wouter";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/constants";
import { useTr } from "@/lib/i18n";

export function Footer() {
  const tr = useTr();
  return (
    <footer className="bg-black border-t border-white/10 pt-20 pb-10">
      <div className="container mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-16">
          <div className="col-span-1 md:col-span-2">
            <Link href="/" className="block mb-6">
              <img src={logo} width={400} height={298} alt="Royal Midnight" className="h-28 w-auto max-w-xs object-contain object-left" />
            </Link>
            <p className="text-gray-400 text-sm max-w-sm leading-relaxed mb-8">
              {tr("South Florida's premier black car service. Discretion, reliability, and first-class comfort. Covering FLL, MIA, and PBI airports.")}
            </p>
          </div>
          
          <div>
            <h4 className="text-white uppercase tracking-widest text-xs font-bold mb-6">{tr("Explore")}</h4>
            <ul className="space-y-4">
              <li>
                <Link href="/" className="text-gray-400 hover:text-primary text-sm transition-colors">{tr("Home")}</Link>
              </li>
              <li>
                <Link href="/fleet" className="text-gray-400 hover:text-primary text-sm transition-colors">{tr("The Fleet")}</Link>
              </li>
              <li>
                <Link href="/pricing" className="text-gray-400 hover:text-primary text-sm transition-colors">{tr("Pricing")}</Link>
              </li>
              <li>
                <Link href="/faq" className="text-gray-400 hover:text-primary text-sm transition-colors">{tr("FAQ")}</Link>
              </li>
              <li>
                <Link href="/book" className="text-gray-400 hover:text-primary text-sm transition-colors">{tr("Reserve Now")}</Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-white uppercase tracking-widest text-xs font-bold mb-6">{tr("Airports")}</h4>
            <ul className="space-y-4 mb-10">
              {["FLL", "MIA", "PBI"].map((code) => (
                <li key={code}>
                  <Link href={`/airports/${code.toLowerCase()}`} className="text-gray-400 hover:text-primary text-sm transition-colors">{tr("{0} car service", code)}</Link>
                </li>
              ))}
            </ul>
            <h4 className="text-white uppercase tracking-widest text-xs font-bold mb-6">{tr("Connect")}</h4>
            <ul className="space-y-4">
              <li>
                <a href={`tel:${PHONE_TEL}`} className="text-primary hover:text-primary/80 text-sm tracking-wider transition-colors">{PHONE_DISPLAY}</a>
              </li>
              <li>
                <a href="mailto:support@royalmidnight.com" className="text-gray-400 hover:text-primary text-sm transition-colors">support@royalmidnight.com</a>
              </li>
            </ul>
          </div>
        </div>
        
        <div className="pt-8 border-t border-white/10 flex flex-col md:flex-row items-center justify-between">
          <p className="text-gray-400 text-xs">
            {tr("© {0} Royal Midnight Chauffeur Service. All rights reserved.", new Date().getFullYear())}
          </p>
          <div className="flex space-x-6 mt-4 md:mt-0">
            <Link href="/privacy" className="text-gray-400 text-xs hover:text-white transition-colors">{tr("Privacy Policy")}</Link>
            <Link href="/terms" className="text-gray-400 text-xs hover:text-white transition-colors">{tr("Terms of Service")}</Link>
            <Link href="/driver-app" className="text-gray-400 text-xs hover:text-white transition-colors">{tr("Chauffeur App")}</Link>
            <Link href="/driver-agreement" className="text-gray-400 text-xs hover:text-white transition-colors">{tr("Chauffeur Agreement")}</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
