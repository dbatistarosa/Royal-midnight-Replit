import logo from "@/assets/logo.webp";
import { Link, useLocation } from "wouter";
import { Menu, X, User, LogOut, LayoutDashboard, Car, Phone } from "lucide-react";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/constants";
import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth";
import { LanguageButton } from "@/components/LanguageSwitch";
import { useTr } from "@/lib/i18n";

export function Navbar() {
  const tr = useTr();
  const [location, setLocation] = useLocation();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const { user, logout } = useAuth();
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const marketingLinks = [
    { name: tr("Home"), path: "/" },
    { name: tr("About"), path: "/about" },
    { name: tr("Services"), path: "/services" },
    { name: tr("Fleet"), path: "/fleet" },
    { name: tr("Contact"), path: "/contact" },
    { name: tr("Drive with Us"), path: "/driver/onboarding" },
  ];

  /**
   * A signed-in chauffeur is not shopping for a ride.
   *
   * The public marketing nav — and the Reserve Now button next to it — filled
   * the whole mobile sheet for drivers, burying the two things they actually
   * open the site for. "Drive with Us" is the recruitment page they already
   * completed, so it is the most misleading entry of all. They keep the portal
   * link and Sign Out; everyone else is unaffected.
   */
  const isDriver = user?.role === "driver";
  const navLinks = isDriver ? [] : marketingLinks;

  function handleLogout() {
    logout();
    setAccountMenuOpen(false);
    setLocation("/");
  }

  const portalLink = user?.role === "admin"
    ? "/admin"
    : user?.role === "driver"
    ? "/driver/dashboard"
    : user?.role === "corporate"
    ? "/corporate/dashboard"
    : "/passenger/dashboard";

  const portalLabel = user?.role === "admin"
    ? tr("Director's Office")
    : user?.role === "driver"
    ? tr("Driver Portal")
    : user?.role === "corporate"
    ? tr("Corporate Portal")
    : tr("My Account");

  return (
    <nav
      className={`fixed top-0 w-full z-50 transition-all duration-300 ${
        isScrolled || location !== "/"
          ? "bg-black/90 backdrop-blur-md border-b border-white/10 py-1"
          : "bg-transparent py-2"
      }`}
    >
      <div className="container mx-auto px-6 flex items-center justify-between">
        <Link href="/" className="flex items-center">
          <img src={logo} width={400} height={298} alt="Royal Midnight" className="h-24 w-auto max-w-[260px] object-contain object-left" />
        </Link>

        {/* Desktop Nav */}
        <div className="hidden lg:flex items-center space-x-4 xl:space-x-5 2xl:space-x-8">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              href={link.path}
              className={`text-sm uppercase tracking-wider transition-colors ${
                location === link.path
                  ? "text-primary"
                  : "text-gray-300 hover:text-white"
              }`}
            >
              {tr(link.name)}
            </Link>
          ))}

          {user ? (
            <div className="relative" ref={accountRef}>
              <button
                onClick={() => setAccountMenuOpen(!accountMenuOpen)}
                className="flex items-center gap-2 text-sm uppercase tracking-wider text-gray-300 hover:text-white transition-colors border border-white/20 hover:border-primary/50 px-4 py-2"
              >
                <User className="w-4 h-4" />
                <span className="hidden lg:block max-w-[120px] truncate">{user.name.split(" ")[0]}</span>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-52 bg-black border border-white/10 shadow-2xl py-1 z-50">
                  <div className="px-4 py-3 border-b border-white/10">
                    <p className="text-white text-sm font-medium truncate">{user.name}</p>
                    <p className="text-gray-400 text-xs truncate">{user.email}</p>
                  </div>
                  <Link
                    href={portalLink}
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 text-sm text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    {tr(portalLabel)}
                  </Link>
                  {user.role === "passenger" && (
                    <Link
                      href="/passenger/rides"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 text-sm text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                    >
                      <Car className="w-4 h-4" />
                      {tr("My Rides")}
                    </Link>
                  )}
                  <Link href="/auth/verify-email" onClick={() => setAccountMenuOpen(false)} className="block px-4 py-3 text-sm text-gray-300 hover:text-white">{tr("Verify email")}</Link>
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-3 w-full px-4 py-3 text-sm text-gray-300 hover:text-white hover:bg-white/5 transition-colors border-t border-white/10"
                  >
                    <LogOut className="w-4 h-4" />
                    {tr("Sign Out")}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Button asChild variant="outline" className="border-white/20 text-white hover:border-primary hover:text-primary bg-transparent rounded-none uppercase tracking-widest text-xs px-3 xl:px-5 py-5">
              <Link href="/auth/login">
                {tr("Sign In")}
              </Link>
            </Button>
          )}

          <a
            href={`tel:${PHONE_TEL}`}
            aria-label={tr("Call {0}", PHONE_DISPLAY)}
            className="flex items-center gap-2 text-primary hover:text-primary/80 text-sm tracking-wider whitespace-nowrap transition-colors"
          >
            <Phone className="w-4 h-4" />
            <span className="hidden xl:inline">{PHONE_DISPLAY}</span>
          </a>

          <LanguageButton />

          {!isDriver && (
            <Button asChild className="bg-primary text-black hover:bg-primary/90 font-medium uppercase tracking-widest text-xs px-4 xl:px-5 2xl:px-8 py-6 rounded-none">
              <Link href="/book">
                {tr("Reserve Now")}
              </Link>
            </Button>
          )}
        </div>

        {/* Phones get Reserve in the bar and the number inside the menu, so
            the easiest tap is a booking and not a call. Tablets fit both. */}
        <div className="lg:hidden flex items-center gap-2 sm:gap-5">
          <a
            href={`tel:${PHONE_TEL}`}
            aria-label={tr("Call {0}", PHONE_DISPLAY)}
            className={`${isDriver ? "flex" : "hidden md:flex"} items-center justify-center w-11 h-11 border border-primary/40 text-primary hover:bg-primary/10 transition-colors`}
          >
            <Phone size={18} />
          </a>
          {/* The narrowest phones have no room here: they get it in the menu. */}
          <LanguageButton className="hidden min-[360px]:flex w-9 sm:w-auto" />
          {!isDriver && (
            <Link
              href="/book"
              onClick={() => { setMobileMenuOpen(false); window.scrollTo({ top: 0 }); }}
              className="flex items-center justify-center h-11 px-4 sm:px-6 bg-primary text-black hover:bg-primary/90 font-medium uppercase tracking-wider text-xs transition-colors"
            >
              {tr("Reserve")}
            </Link>
          )}
          <button
            className="text-white flex items-center justify-center w-11 h-11 -mr-2.5"
            aria-label={mobileMenuOpen ? tr("Close menu") : tr("Open menu")}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Mobile Nav Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden absolute top-full left-0 w-full bg-black/95 backdrop-blur-xl border-b border-white/10 py-6 px-6 flex flex-col space-y-6">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              href={link.path}
              onClick={() => setMobileMenuOpen(false)}
              className={`text-lg font-serif tracking-widest ${
                location === link.path ? "text-primary" : "text-white"
              }`}
            >
              {tr(link.name)}
            </Link>
          ))}
          {user ? (
            <>
              <Link href={portalLink} onClick={() => setMobileMenuOpen(false)} className="text-lg font-serif tracking-widest text-primary">
                {tr(portalLabel)}
              </Link>
              <button onClick={() => { handleLogout(); setMobileMenuOpen(false); }} className="text-left text-lg font-serif tracking-widest text-gray-400">
                {tr("Sign Out")}
              </button>
            </>
          ) : (
            <Link href="/auth/login" onClick={() => setMobileMenuOpen(false)} className="text-lg font-serif tracking-widest text-gray-300">
              {tr("Sign In")}
            </Link>
          )}
          {!isDriver && (
            <Button asChild className="w-full bg-primary text-black hover:bg-primary/90 font-medium uppercase tracking-widest text-sm py-6 rounded-none">
              <Link href="/book" onClick={() => setMobileMenuOpen(false)}>
                {tr("Reserve Now")}
              </Link>
            </Button>
          )}
          <a
            href={`tel:${PHONE_TEL}`}
            className="flex items-center gap-3 text-sm tracking-wider text-gray-300"
          >
            <Phone className="w-4 h-4" />
            {tr("Call {0}", PHONE_DISPLAY)}
          </a>
          <LanguageButton className="min-[360px]:hidden justify-start" />
        </div>
      )}
    </nav>
  );
}
