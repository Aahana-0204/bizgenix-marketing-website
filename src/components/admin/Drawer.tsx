"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useRef } from "react";
export default function Drawer({
  title,
  description,
  open,
  onClose,
  children,
  className = "",
  badge,
  actions,
  footer,
}: {
  title: string;
  description: string;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="admin-overlay" />
        <Dialog.Content
          className={`admin-drawer ${className}`}
          onOpenAutoFocus={() => {
            opener.current =
              document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
          }}
          onCloseAutoFocus={(event) => {
            if (opener.current?.isConnected) {
              event.preventDefault();
              opener.current.focus({ preventScroll: true });
            }
          }}
        >
          <header className="admin-drawer-header">
            <div className="admin-drawer-heading">
              <div>
                {className.includes("admin-meeting-drawer") && (
                  <span className="admin-drawer-brand">
                    {className.includes("admin-reschedule-modal")
                      ? "BIZGENIX AI · RESCHEDULE"
                      : "BIZGENIX AI · MEETING DETAILS"}
                  </span>
                )}
                <div className="admin-drawer-title-row">
                  <Dialog.Title>{title}</Dialog.Title>
                  {badge}
                </div>
                <Dialog.Description>{description}</Dialog.Description>
              </div>
              <Dialog.Close
                aria-label={
                  className.includes("admin-reschedule-modal")
                    ? "Close reschedule"
                    : "Close details"
                }
                className="admin-icon"
              >
                <X size={22} />
              </Dialog.Close>
            </div>
            {actions && <div className="admin-drawer-toolbar">{actions}</div>}
          </header>
          <div className="admin-drawer-body">{children}</div>
          {footer && <footer className="admin-drawer-footer">{footer}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
