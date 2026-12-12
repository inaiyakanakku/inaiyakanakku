import React from 'react';
import { BellPlus, BookOpen, FileText, Keyboard, Settings, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface UserManualModalProps {
  open: boolean;
  onClose: () => void;
}

const GUIDE_SECTIONS = [
  {
    icon: FileText,
    title: 'Billing, Invoices & POS',
    items: [
      'Use + Create in the top bar or Invoices / Orders / Quotations to create GST or non-GST documents.',
      'Share public Pay & Download links via Share & Pay on any invoice for instant customer payment confirmation.',
    ],
  },
  {
    icon: BellPlus,
    title: 'Reminders & Notification Center',
    items: [
      'Click the Add Reminder icon in the top header for quick general reminders (One-time, Daily, Weekly, Monthly, Yearly).',
      'Select records in any list view or open a record details page to attach reminders with live record fields.',
      'Notifications auto-clear 7 days after they are notified; reminder alerts can be Snoozed or Dismissed right from the bell menu.',
    ],
  },
  {
    icon: Settings,
    title: 'Personal & Workspace Settings',
    items: [
      'Set your preferred Date Format and 12h / 24h Time Format under Settings → Personal → User Profile.',
      'Customize templates, numbering sequences, email SMTP, and audit timelines in Settings.',
    ],
  },
  {
    icon: Keyboard,
    title: 'Quick Shortcuts',
    items: [
      'Cmd/Ctrl + K opens global command search across modules and settings.',
      'Use the Profile menu to switch Subscription plans, open this User Manual, or sign out.',
    ],
  },
];

export const UserManualModal: React.FC<UserManualModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">User Manual &amp; Quick Guide</h2>
              <p className="text-[11px] text-muted-foreground">Key workflows for billing, reminders, and settings</p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
          {GUIDE_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            return (
              <div key={sec.title} className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <Icon className="h-3.5 w-3.5 text-primary" />
                  <span>{sec.title}</span>
                </div>
                <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-5">
                  {sec.items.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-border bg-muted/20 flex justify-end">
          <Button type="button" variant="primary" size="sm" onClick={onClose} className="text-xs">
            Got it
          </Button>
        </div>
      </div>
    </div>
  );
};
