import { PortalLayout } from "@/components/layout/PortalLayout";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { useAuth } from "@/contexts/auth";
import { LayoutDashboard, Plus, BookOpen, User, Building2, Mail, Phone } from "lucide-react";
import { corporateNavItems } from "@/config/portalNav";
import { useTr } from "@/lib/i18n";


function CorporateProfileInner() {
  const tr = useTr();
  const { user } = useAuth();
  const [companyName, contactName] = (user?.name ?? "").split(" — ");

  return (
    <PortalLayout title={tr("Corporate Portal")} navItems={corporateNavItems}>
      <div className="mb-8">
        <h1 className="font-serif text-2xl sm:text-3xl mb-1">{tr("Account Profile")}</h1>
        <p className="text-muted-foreground text-sm">{tr("Your corporate account information.")}</p>
      </div>

      <div className="max-w-lg space-y-6">
        <div className="bg-card border border-border p-6 sm:p-8 space-y-6">
          <h2 className="font-serif text-lg border-b border-border pb-4">{tr("Company Details")}</h2>

          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
              <Building2 className="w-7 h-7 text-primary" />
            </div>
            <div>
              <p className="font-medium text-lg">{companyName || user?.name}</p>
              <p className="text-xs uppercase tracking-widest text-muted-foreground">{tr("Corporate Account")}</p>
            </div>
          </div>

          {contactName && (
            <div>
              <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1">{tr("Contact Name")}</p>
              <p className="text-sm">{contactName}</p>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-0.5">{tr("Email")}</p>
                <p className="text-sm">{user?.email}</p>
              </div>
            </div>
            {user?.phone && (
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-widest mb-0.5">{tr("Phone")}</p>
                  <p className="text-sm">{user.phone}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-card border border-border p-6 sm:p-8">
          <h2 className="font-serif text-lg border-b border-border pb-4 mb-4">{tr("Billing")}</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {tr("Your account is set up for corporate billing. All trips are billed monthly to your account. For billing inquiries, contact us at ")}
            <a href="mailto:support@royalmidnight.com" className="text-primary hover:text-primary/80 transition-colors">
              support@royalmidnight.com
            </a>
            .
          </p>
        </div>

        <div className="bg-card border border-border p-6 sm:p-8">
          <h2 className="font-serif text-lg border-b border-border pb-4 mb-4">{tr("Support")}</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {tr("For account changes, password resets, or corporate inquiries, contact your Royal Midnight account manager at ")}
            <a href="mailto:support@royalmidnight.com" className="text-primary hover:text-primary/80 transition-colors">
              support@royalmidnight.com
            </a>
            {tr(" or call ")}
            <a href="tel:+17282304531" className="text-primary hover:text-primary/80 transition-colors">
              +1 (728) 230-4531
            </a>
            .
          </p>
        </div>
      </div>
    </PortalLayout>
  );
}

export default function CorporateProfile() {
  return (
    <AuthGuard requiredRole="corporate">
      <CorporateProfileInner />
    </AuthGuard>
  );
}
