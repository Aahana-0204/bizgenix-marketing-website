import { Action } from "../actions/Actions";
import { WhatsAppLink } from "../actions/WhatsApp";
import { Icon } from "../ui/Icon";
export function Buttons({ whatsapp = false }: { whatsapp?: boolean }) {
  return (
    <div className="button-pair">
      <Action className="button">
        Book Free Demo
        <Icon name="arrow" size={19} />
      </Action>
      {whatsapp && (
        <WhatsAppLink surface="hero" className="button secondary whatsapp" />
      )}
      <Action kind="start" className="button secondary">
        Get Started
        <Icon name="right" size={18} />
      </Action>
    </div>
  );
}
