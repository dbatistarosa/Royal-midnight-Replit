import { useState, useEffect, useCallback } from "react";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { LayoutDashboard, Calendar, Users, Car, Map, DollarSign, Tag, MessageSquare, BarChart, Settings, Plus, Pencil, Trash2, X, Loader2, PowerOff, Wallet, Gift } from "lucide-react";
import { format } from "@/lib/formatDate";
import { API_BASE } from "@/lib/constants";
import { useAuth } from "@/contexts/auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminNavItems } from "@/config/portalNav";
import { useTr } from "@/lib/i18n";


type Promo = {
  id: number;
  code: string;
  description: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  maxUses?: number | null;
  maxUsesPerUser?: number | null;
  usedCount: number;
  isActive: boolean;
  expiresAt?: string | null;
};

type FormData = {
  code: string;
  description: string;
  discountType: string;
  discountValue: string;
  maxUses: string;
  maxUsesPerUser: string;
  expiresAt: string;
};

const EMPTY: FormData = { code: "", description: "", discountType: "percentage", discountValue: "", maxUses: "", maxUsesPerUser: "", expiresAt: "" };
const LABEL = "text-gray-400 uppercase tracking-widest text-xs block mb-1.5";
const INPUT = "bg-white/5 border-white/10 text-white rounded-none h-10 text-sm";

function Modal({ title, onClose, onSubmit, submitting, children }: {
  title: string; onClose: () => void; onSubmit: () => void; submitting: boolean; children: React.ReactNode;
}) {
  const tr = useTr();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="bg-card border border-border w-full max-h-[90vh] overflow-y-auto max-w-lg">
        <div className="flex items-center justify-between px-7 py-5 border-b border-border">
          <h2 className="font-serif text-xl">{tr(title)}</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-7 space-y-5">{children}</div>
        <div className="px-7 py-5 border-t border-border flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} className="rounded-none border-white/20 text-white hover:bg-white/10 text-xs uppercase tracking-widest">{tr("Cancel")}</Button>
          <Button onClick={onSubmit} disabled={submitting} className="bg-primary text-black hover:bg-primary/90 rounded-none text-xs uppercase tracking-widest px-6">
            {submitting ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />{tr("Saving...")}</> : tr("Save")}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function AdminPromos() {
  const tr = useTr();
  const { token } = useAuth();
  const { toast } = useToast();
  const [promos, setPromos] = useState<Promo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editPromo, setEditPromo] = useState<Promo | null>(null);
  const [form, setForm] = useState<FormData>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<number | null>(null);

  const authHdr = token ? `Bearer ${token}` : "";

  const refetch = useCallback(() => {
    setIsLoading(true);
    fetch(`${API_BASE}/promos`, { headers: { Authorization: authHdr } })
      .then(r => r.ok ? r.json() as Promise<Promo[]> : Promise.resolve([]))
      .then(data => setPromos(Array.isArray(data) ? data : []))
      .catch(() => setPromos([]))
      .finally(() => setIsLoading(false));
  }, [authHdr]);

  useEffect(() => { refetch(); }, [refetch]);

  const openCreate = () => { setEditPromo(null); setForm(EMPTY); setModalOpen(true); };
  const openEdit = (p: Promo) => {
    setEditPromo(p);
    setForm({
      code: p.code,
      description: p.description,
      discountType: p.discountType,
      discountValue: String(p.discountValue),
      maxUses: p.maxUses ? String(p.maxUses) : "",
      maxUsesPerUser: p.maxUsesPerUser ? String(p.maxUsesPerUser) : "",
      expiresAt: p.expiresAt ? p.expiresAt.slice(0, 10) : "",
    });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!editPromo && (!form.code || !form.description || !form.discountValue)) {
      toast({ title: tr("Missing fields"), description: tr("Code, description, and discount value are required."), variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const res = editPromo
        ? await fetch(`${API_BASE}/promos/${editPromo.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: authHdr },
            body: JSON.stringify({
              description: form.description || undefined,
              expiresAt: form.expiresAt || null,
              maxUsesPerUser: form.maxUsesPerUser ? parseInt(form.maxUsesPerUser) : null,
            }),
          })
        : await fetch(`${API_BASE}/promos`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: authHdr },
            body: JSON.stringify({
              code: form.code.toUpperCase(),
              description: form.description,
              discountType: form.discountType,
              discountValue: parseFloat(form.discountValue),
              maxUses: form.maxUses ? parseInt(form.maxUses) : null,
              maxUsesPerUser: form.maxUsesPerUser ? parseInt(form.maxUsesPerUser) : null,
              expiresAt: form.expiresAt || null,
            }),
          });
      if (!res.ok) { const e = await res.json() as { error?: string }; throw new Error(e.error ?? "Failed"); }
      toast({ title: editPromo ? tr("Promo updated") : tr("Promo created") });
      setModalOpen(false);
      refetch();
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Could not save promo."), variant: "destructive" });
    }
    setSaving(false);
  };

  const handleToggle = async (p: Promo) => {
    setActionId(p.id);
    try {
      const res = await fetch(`${API_BASE}/promos/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: authHdr },
        body: JSON.stringify({ isActive: !p.isActive }),
      });
      if (!res.ok) { const e = await res.json() as { error?: string }; throw new Error(e.error ?? "Failed"); }
      toast({ title: p.isActive ? tr("Promo deactivated") : tr("Promo activated") });
      refetch();
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Could not update promo."), variant: "destructive" });
    }
    setActionId(null);
  };

  const handleDelete = async (id: number) => {
    setActionId(id);
    try {
      const res = await fetch(`${API_BASE}/promos/${id}`, { method: "DELETE", headers: { Authorization: authHdr } });
      if (!res.ok) { const e = await res.json() as { error?: string }; throw new Error(e.error ?? "Failed"); }
      toast({ title: tr("Promo deleted") });
      refetch();
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Could not delete promo."), variant: "destructive" });
    }
    setActionId(null);
  };

  const setField = (k: keyof FormData, v: string) => setForm(prev => ({ ...prev, [k]: v }));

  return (
    <PortalLayout title={tr("Royal Admin")} navItems={adminNavItems}>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-6 sm:mb-8 gap-3">
        <h1 className="font-serif text-2xl sm:text-3xl">{tr("Promo Codes")}</h1>
        <Button onClick={openCreate} className="bg-primary text-black hover:bg-primary/90 rounded-none text-xs uppercase tracking-widest px-5 min-h-[44px] self-start sm:self-auto">
          <Plus className="w-4 h-4 mr-2" />{tr("New Code")}
        </Button>
      </div>

      <div className="bg-card border border-border rounded-none overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[500px]">
            <thead className="bg-background/50 border-b border-border">
              <tr>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Code")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs hidden md:table-cell">{tr("Description")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Discount")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Uses")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs hidden md:table-cell">{tr("Expires")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Status")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin inline mr-2" />{tr("Loading...")}
                </td></tr>
              ) : !promos.length ? (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-muted-foreground">{tr("No promo codes found.")}</td></tr>
              ) : promos.map(p => (
                <tr key={p.id} className="hover:bg-background/50 transition-colors">
                  <td className="px-5 py-4 font-mono font-bold text-primary">{p.code}</td>
                  <td className="px-5 py-4 hidden md:table-cell text-muted-foreground">{p.description}</td>
                  <td className="px-5 py-4">
                    {p.discountType === "percentage" ? `${p.discountValue}%` : `$${p.discountValue}`}
                  </td>
                  <td className="px-5 py-4 text-muted-foreground">
                    {p.usedCount}{p.maxUses ? ` / ${p.maxUses}` : ""}
                    {p.maxUsesPerUser ? (
                      <span className="block text-[11px] text-muted-foreground/70">
                        {tr("max {0} per customer", p.maxUsesPerUser)}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-5 py-4 hidden md:table-cell text-muted-foreground">
                    {p.expiresAt ? format(new Date(p.expiresAt), "MMM d, yyyy") : tr("Never")}
                  </td>
                  <td className="px-5 py-4">
                    <span className={p.isActive ? "text-green-400 text-xs" : "text-gray-400 text-xs"}>
                      {p.isActive ? tr("Active") : tr("Inactive")}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <button onClick={() => openEdit(p)} title={tr("Edit expiry")} className="text-muted-foreground hover:text-white transition-colors">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleToggle(p)}
                        disabled={actionId === p.id}
                        title={p.isActive ? tr("Deactivate") : tr("Activate")}
                        className="text-muted-foreground hover:text-amber-400 transition-colors"
                      >
                        {actionId === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <PowerOff className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => { if (confirm(tr("Delete promo code \"{0}\"?", p.code))) handleDelete(p.id); }}
                        disabled={actionId === p.id}
                        title={tr("Delete")}
                        className="text-muted-foreground hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <Modal title={editPromo ? tr("Edit Promo — {0}", editPromo.code) : tr("New Promo Code")} onClose={() => setModalOpen(false)} onSubmit={handleSubmit} submitting={saving}>
          {!editPromo && (
            <div>
              <label className={LABEL}>{tr("Code *")}</label>
              <Input
                value={form.code}
                onChange={e => setField("code", e.target.value.toUpperCase())}
                className={INPUT}
                placeholder={tr("WELCOME20")}
              />
            </div>
          )}
          {editPromo && (
            <div className="bg-white/5 border border-white/10 px-4 py-3 text-sm text-muted-foreground">
              {tr("Code: ")}<strong className="text-white font-mono">{editPromo.code}</strong>{tr(" — discount terms cannot be changed. Delete and recreate to change discount value/type.")}
            </div>
          )}
          <div>
            <label className={LABEL}>{tr("Description {0}", editPromo ? "" : "*")}</label>
            <Input value={form.description} onChange={e => setField("description", e.target.value)} className={INPUT} placeholder={tr("Welcome discount for new passengers")} />
          </div>
          {!editPromo && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={LABEL}>{tr("Discount Type *")}</label>
                  <select value={form.discountType} onChange={e => setField("discountType", e.target.value)} className="bg-white/5 border border-white/10 text-white rounded-none h-10 text-sm px-3 w-full">
                    <option value="percentage">{tr("Percentage (%)")}</option>
                    <option value="fixed">{tr("Fixed ($)")}</option>
                  </select>
                </div>
                <div>
                  <label className={LABEL}>{tr("Discount Value *")}</label>
                  <Input type="number" step="0.01" value={form.discountValue} onChange={e => setField("discountValue", e.target.value)} className={INPUT} placeholder={form.discountType === "percentage" ? "20" : "10.00"} />
                </div>
              </div>
              <div>
                <label className={LABEL}>{tr("Max Uses (total)")}</label>
                <Input type="number" min="1" value={form.maxUses} onChange={e => setField("maxUses", e.target.value)} className={INPUT} placeholder={tr("Leave blank for unlimited")} />
                <p className="text-[11px] text-muted-foreground mt-1">{tr("Across every customer combined.")}</p>
              </div>
              <div>
                <label className={LABEL}>{tr("Max Uses Per Customer")}</label>
                <Input type="number" min="1" value={form.maxUsesPerUser} onChange={e => setField("maxUsesPerUser", e.target.value)} className={INPUT} placeholder={tr("Leave blank for unlimited")} />
                <p className="text-[11px] text-muted-foreground mt-1">
                  {tr("How many times one person may use it — set 1 for \"once per customer\". A code with this set requires the passenger to be signed in, since there is otherwise no identity to count against.")}
                </p>
              </div>
            </>
          )}
          <div>
            <label className={LABEL}>{tr("Expiry Date")}</label>
            <Input type="date" value={form.expiresAt} onChange={e => setField("expiresAt", e.target.value)} className={INPUT} />
          </div>
        </Modal>
      )}
    </PortalLayout>
  );
}
