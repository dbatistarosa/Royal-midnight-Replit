import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useCreateTicket } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Mail, Phone, MapPin } from "lucide-react";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/constants";
import { PageSeo } from "@/components/PageSeo";
import { useTr } from "@/lib/i18n";

const formSchema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email("Invalid email address"),
  subject: z.string().min(5, "Subject is required"),
  message: z.string().min(10, "Message must be at least 10 characters"),
});

export default function Contact() {
  const tr = useTr();
  const { toast } = useToast();
  const createTicket = useCreateTicket();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      email: "",
      subject: "",
      message: "",
    },
  });

  function onSubmit(values: z.infer<typeof formSchema>) {
    createTicket.mutate(
      {
        data: {
          ...values,
          priority: "medium" as const,
        },
      },
      {
        onSuccess: () => {
          toast({
            title: tr("Message Sent"),
            description: tr("We've received your message and will respond shortly."),
          });
          form.reset();
        },
        onError: () => {
          toast({
            title: tr("Error"),
            description: tr("Failed to send message. Please try again."),
            variant: "destructive",
          });
        },
      }
    );
  }

  return (
    <div className="py-24">
      <PageSeo
        title={tr("Contact Us – Royal Midnight")}
        description={tr("Call, text or email Royal Midnight about a reservation, a corporate account or any question about our South Florida car service.")}
        path="/contact"
      />
      <div className="container mx-auto max-w-6xl px-4">
        <div className="text-center mb-16">
          <h1 className="font-serif text-3xl sm:text-4xl md:text-6xl mb-6">{tr("Contact Us")}</h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            {tr("Available 24/7. How may we assist you today?")}
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-16">
          <div>
            <h2 className="font-serif text-3xl mb-8">{tr("Get in Touch")}</h2>
            <div className="space-y-8 mb-12">
              <div className="flex items-start gap-4">
                <div className="bg-card border border-border p-3 rounded-full shrink-0">
                  <Phone className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h3 className="font-medium mb-1">{tr("Phone")}</h3>
                  <a href={`tel:${PHONE_TEL}`} className="text-primary hover:underline">{PHONE_DISPLAY}</a>
                  <p className="mt-1"><a href={`sms:${PHONE_TEL}`} className="text-primary hover:underline">{tr("Send a text")}</a></p>
                  <p className="text-sm text-muted-foreground mt-1">{tr("Available 24/7 for immediate assistance")}</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="bg-card border border-border p-3 rounded-full shrink-0">
                  <Mail className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h3 className="font-medium mb-1">{tr("Email")}</h3>
                  <a href="mailto:support@royalmidnight.com" className="text-primary hover:underline">support@royalmidnight.com</a>
                  <p className="text-sm text-muted-foreground mt-1">{tr("We aim to respond within 1 hour")}</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="bg-card border border-border p-3 rounded-full shrink-0">
                  <MapPin className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h3 className="font-medium mb-1">{tr("Location")}</h3>
                  <p className="text-muted-foreground">{tr("South Florida, USA")}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-card border border-border p-8 rounded-lg">
            <h3 className="font-serif text-2xl mb-6">{tr("Send a Message")}</h3>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{tr("Name")}</FormLabel>
                      <FormControl>
                        <Input placeholder={tr("Your full name")} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{tr("Email")}</FormLabel>
                      <FormControl>
                        <Input placeholder="your.email@example.com" type="email" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="subject"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{tr("Subject")}</FormLabel>
                      <FormControl>
                        <Input placeholder={tr("How can we help?")} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="message"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{tr("Message")}</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder={tr("Please provide details...")} 
                          className="min-h-[120px]"
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" className="w-full" disabled={createTicket.isPending}>
                  {createTicket.isPending ? tr("Sending...") : tr("Send Message")}
                </Button>
              </form>
            </Form>
          </div>
        </div>
      </div>
    </div>
  );
}
