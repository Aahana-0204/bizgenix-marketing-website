"use client";
import { track } from "@/lib/tracking";
import { WhatsAppIcon } from "../ui/WhatsAppIcon";

/**
 * The Bizgenix AI agent answers this number, not a person. Keep the prefilled
 * text exactly as it is: the agent uses it to recognise a landing page enquiry.
 */
export const whatsappUrl =
  "https://wa.me/918780671906?text=Hi%2C%20mujhe%20Bizgenix%20CRM%20ka%20free%20demo%20chahiye";

export function WhatsAppLink({
  surface,
  className = "",
  children = (
    <>
      <WhatsAppIcon size={19} />
      Chat on WhatsApp
    </>
  ),
}: {
  surface: "hero" | "mobile_bar" | "footer";
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <a
      href={whatsappUrl}
      className={className}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => track("whatsapp_click", { surface })}
    >
      {children}
    </a>
  );
}
