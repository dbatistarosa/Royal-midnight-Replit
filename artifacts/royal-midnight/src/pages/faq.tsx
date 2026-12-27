import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Link } from "wouter";
import { PageSeo } from "@/components/PageSeo";
import { FAQ_ITEMS, SCHEMA } from "@/config/schema";
import { useTr } from "@/lib/i18n";

export default function FAQ() {
  const tr = useTr();
  return (
    <div className="py-24 min-h-screen">
      <PageSeo
        title={tr("Booking and Airport Pickup FAQ – Royal Midnight")}
        description={tr("How to book, what the price includes, airport pickup, flight delays, child seats, extra stops and the cancellation policy.")}
        path="/faq"
        schema={SCHEMA.faq}
      />
      <div className="container mx-auto max-w-3xl px-4">
        <div className="text-center mb-16">
          <h1 className="font-serif text-3xl sm:text-4xl md:text-6xl mb-6">{tr("Frequently Asked Questions")}</h1>
          <p className="text-xl text-muted-foreground">
            {tr("Everything you need to know about the Royal Midnight experience.")}
          </p>
        </div>

        <div className="bg-card border border-border p-8 rounded-lg">
          <Accordion type="single" collapsible className="w-full">
            {FAQ_ITEMS.map((faq, index) => (
              <AccordionItem key={index} value={`item-${index}`}>
                <AccordionTrigger className="text-left font-serif text-lg">
                  {tr(faq.question)}
                </AccordionTrigger>
                <AccordionContent forceMount className="text-muted-foreground text-base leading-relaxed">
                  {tr(faq.answer)}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>

        <div className="mt-12 text-center">
          <p className="text-muted-foreground mb-4">{tr("Still have questions?")}</p>
          <Link href="/contact" className="text-primary hover:underline font-medium">
            {tr("Contact our Concierge Team")}
          </Link>
        </div>
      </div>
    </div>
  );
}
