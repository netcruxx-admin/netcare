'use client';

import { useState } from 'react';
import { ChevronDown, KeyRound } from 'lucide-react';
import { ChangePasswordForm } from '@/components/auth/ChangePasswordForm';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

/** The voluntary change, for someone who simply wants a new password rather
 *  than one that was handed to them. Its own card because it is a security
 *  action, not a profile field: it ends every other session, and burying it
 *  inside a form with one Save button would misstate when that happens.
 *
 *  Collapsed until asked for — most visits to a profile are not to change a
 *  password, and three empty password fields under every profile were noise.
 *  It stays open after a successful change so the confirmation is seen. */
export function PasswordCard() {
  const [open, setOpen] = useState(false);

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="bg-white rounded-lg shadow-lg">
      <CollapsibleTrigger className="w-full flex items-center gap-3 p-6 text-left rounded-lg hover:bg-slate-50 transition">
        <KeyRound className="w-5 h-5 text-slate-500 shrink-0" />
        <div className="flex-1 min-w-0">
          <h2 className="font-bold text-lg text-slate-900">Change password</h2>
          <p className="text-sm text-slate-500">
            Changing it signs you out on every other device, and keeps you signed
            in here.
          </p>
        </div>
        <ChevronDown
          className={cn('w-5 h-5 text-slate-400 shrink-0 transition-transform', open && 'rotate-180')}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="px-6 pb-6">
        <div className="max-w-md">
          <ChangePasswordForm />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
