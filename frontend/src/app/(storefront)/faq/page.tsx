import type { Metadata } from "next";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Frequently asked questions about DEKOY sizing, orders, and delivery.",
};

const FAQS = [
  {
    q: "How do I place an order?",
    a: "Browse our collection, select your color and size, add pieces to your bag, and complete our quick guest checkout with Cash on Delivery — no account required.",
  },
  {
    q: "What currency and payment methods are supported?",
    a: "All prices are listed in Bangladeshi Taka (BDT / ৳). We currently offer Cash on Delivery (COD) across Bangladesh.",
  },
  {
    q: "How do I choose the right size?",
    a: "Every product page includes a Size Guide modal with chest, length, and shoulder measurements in inches. If you prefer a looser fit, consider sizing up.",
  },
  {
    q: "Can I exchange a size after delivery?",
    a: "Yes. Unworn pieces with original tags can be exchanged within 7 days of delivery by contacting us on Facebook or calling 01799-093453.",
  },
];

export default function FaqPage() {
  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-2xl">
        <p className="eyebrow eyebrow-tick mb-2">Help Center</p>
        <h1 className="section-heading text-4xl">Frequently Asked Questions</h1>

        <Accordion type="single" collapsible className="mt-8 border-t border-line">
          {FAQS.map((item, idx) => (
            <AccordionItem key={item.q} value={`faq-${idx}`}>
              <AccordionTrigger>{item.q}</AccordionTrigger>
              <AccordionContent>{item.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </div>
  );
}
