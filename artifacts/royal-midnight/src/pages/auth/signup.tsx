import logo from "@/assets/logo.webp";
import { Link, useLocation } from "wouter";
import { PageSeo } from "@/components/PageSeo";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRegister } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { useTr } from "@/lib/i18n";

const signupSchema = z.object({
  name: z.string().min(2, "Full name is required"),
  email: z.string().email("Invalid email address"),
  phone: z.string().min(10, "Phone number is required").optional().or(z.literal("")),
  // Must match MIN_PASSWORD_LENGTH in the API's passwordPolicy.ts.
  password: z.string().min(12, "Password must be at least 12 characters"),
  confirmPassword: z.string(),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

type SignupFormValues = z.infer<typeof signupSchema>;

export default function Signup() {
  const tr = useTr();
  const [, setLocation] = useLocation();
  const { login } = useAuth();
  const { toast } = useToast();
  const registerMutation = useRegister();

  const form = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: "", email: "", phone: "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values: SignupFormValues) {
    try {
      const referralCode =
        new URLSearchParams(window.location.search).get("ref") ?? localStorage.getItem("rm_referral_code");

      const data = {
        name: values.name,
        email: values.email,
        phone: values.phone || null,
        password: values.password,
        role: "passenger" as const,
      };
      if (referralCode) (data as Record<string, unknown>).referralCode = referralCode;

      const result = await registerMutation.mutateAsync({ data });
      localStorage.removeItem("rm_referral_code");
      login(result.user as any);
      toast({ title: tr("Account created"), description: tr("Welcome to Royal Midnight.") });
      setLocation("/passenger/dashboard");
    } catch (err: any) {
      const msg = err?.response?.data?.error || tr("Could not create account.");
      toast({ title: tr("Registration failed"), description: msg, variant: "destructive" });
    }
  }

  return (
    <div className="min-h-screen bg-[#050505] flex items-center justify-center px-6 pt-24 pb-16">
      <PageSeo
        title={tr("Create Account")}
        description={tr("Create a Royal Midnight account to manage your luxury transportation bookings, track rides in real time, and access your reservation history.")}
        path="/auth/signup"
        noIndex={true}
      />
      <div className="w-full max-w-md">
        <div className="text-center mb-12">
          <Link href="/" className="block mb-8">
            <img src={logo} width={400} height={298} alt="Royal Midnight" className="h-28 w-auto mx-auto max-w-xs object-contain" />
          </Link>
          <h1 className="text-3xl font-serif text-white mb-2">{tr("Create Account")}</h1>
          <p className="text-gray-400 text-sm">{tr("Join the Royal Midnight experience")}</p>
        </div>

        <div className="bg-black border border-white/10 p-10 relative">
          <div className="absolute top-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-primary to-transparent opacity-40" />

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-gray-400 uppercase tracking-widest text-xs">{tr("Full Name")}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={tr("Alexandra Monroe")}
                      className="bg-white/5 border-white/10 text-white rounded-none h-12 focus:border-primary"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-gray-400 uppercase tracking-widest text-xs">{tr("Email Address")}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="your@email.com"
                      className="bg-white/5 border-white/10 text-white rounded-none h-12 focus:border-primary"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="phone" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-gray-400 uppercase tracking-widest text-xs">{tr("Phone Number ")}<span className="text-gray-400">{tr("(optional)")}</span></FormLabel>
                  <FormControl>
                    <Input
                      type="tel"
                      placeholder="+1 (305) 555-0100"
                      className="bg-white/5 border-white/10 text-white rounded-none h-12 focus:border-primary"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="password" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-gray-400 uppercase tracking-widest text-xs">{tr("Password")}</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder={tr("Min. 12 characters")}
                      className="bg-white/5 border-white/10 text-white rounded-none h-12 focus:border-primary"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="confirmPassword" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-gray-400 uppercase tracking-widest text-xs">{tr("Confirm Password")}</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder={tr("Repeat password")}
                      className="bg-white/5 border-white/10 text-white rounded-none h-12 focus:border-primary"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <Button
                type="submit"
                disabled={registerMutation.isPending}
                className="w-full bg-primary text-black hover:bg-primary/90 rounded-none uppercase tracking-widest text-xs py-6 font-medium mt-2"
              >
                {registerMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : tr("Create Account")}
              </Button>
            </form>
          </Form>

          <div className="mt-8 pt-6 border-t border-white/10 text-center">
            <p className="text-gray-400 text-sm">
              {tr("Already have an account? ")}
              <Link href="/auth/login" className="text-primary hover:text-primary/80 transition-colors">
                {tr("Sign in")}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
