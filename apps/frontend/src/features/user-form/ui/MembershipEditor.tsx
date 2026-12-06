import { useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import type { MembershipRole } from '@/entities/membership';

import { listOrganisationsQueryOptions } from '@/entities/organisation';
import { errorMessage } from '@/shared/api';
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  FormField,
  FormMessage,
  Label,
} from '@/shared/ui';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select.js';

export interface MembershipEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the chosen organisation + role when the admin confirms. */
  onConfirm: (organisationId: string, role: MembershipRole) => Promise<void>;
  submitting?: boolean;
}

/**
 * Sub-dialog used by the user-form Memberships tab to add a new membership:
 * pick an organisation + a role. The `instructor` role is disabled unless the
 * picked organisation is a club (the backend enforces the same invariant).
 */
export function MembershipEditor({
  open,
  onOpenChange,
  onConfirm,
  submitting,
}: MembershipEditorProps): React.ReactElement {
  const { t } = useTranslation();
  const { data } = useQuery(listOrganisationsQueryOptions());
  const organisations = data?.data ?? [];

  const [organisationId, setOrganisationId] = React.useState<string>('');
  const [role, setRole] = React.useState<MembershipRole>('orgadmin');
  const [error, setError] = React.useState<string | undefined>();

  const pickedOrg = organisations.find((o) => o.id === organisationId);
  const instructorAllowed = pickedOrg?.type === 'club';

  // Reset-on-close is now driven by the parent via `key={open ? 'open' : 'closed'}`
  // — a fresh mount runs the useState initializers above, replacing the
  // setState-in-effect pattern that react-hooks 7 forbids.

  // Derive effective role inline instead of syncing it via an effect: if the
  // picked org isn't a club, `instructor` isn't allowed — collapse to
  // `orgadmin`. `setRole` still exists for user-driven picks.
  const effectiveRole: MembershipRole =
    !instructorAllowed && role === 'instructor' ? 'orgadmin' : role;

  const handleConfirm = async (): Promise<void> => {
    setError(undefined);
    if (!organisationId) {
      setError(t('admin.users.memberships.organisationRequired', { defaultValue: 'Please select an organisation.' }));
      return;
    }
    try {
      await onConfirm(organisationId, effectiveRole);
      setOrganisationId('');
      setRole('orgadmin');
    } catch (err) {
      setError(errorMessage(t, err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('admin.users.memberships.add', { defaultValue: 'Add membership' })}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <FormField>
            <Label htmlFor="membership-org">
              {t('admin.users.memberships.organisation', { defaultValue: 'Organisation' })}
            </Label>
            <Select value={organisationId} onValueChange={setOrganisationId}>
              <SelectTrigger
                id="membership-org"
                aria-label={t('admin.users.memberships.organisation', { defaultValue: 'Organisation' })}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-64">
                {organisations.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.nameEn} ({o.shortCode})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField>
            <Label htmlFor="membership-role">
              {t('admin.users.memberships.role', { defaultValue: 'Role' })}
            </Label>
            <Select value={effectiveRole} onValueChange={(v) => setRole(v as MembershipRole)}>
              <SelectTrigger
                id="membership-role"
                aria-label={t('admin.users.memberships.role', { defaultValue: 'Role' })}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="orgadmin">
                  {t('admin.users.roles.orgadmin', { defaultValue: 'Organisation administrator' })}
                </SelectItem>
                <SelectItem value="instructor" disabled={!instructorAllowed}>
                  {t('admin.users.roles.instructor', { defaultValue: 'Instructor' })}
                </SelectItem>
              </SelectContent>
            </Select>
            {!instructorAllowed && organisationId ? (
              <p className="text-xs text-on-surface-variant">
                {t('admin.users.errors.instructorRequiresClub', {
                  defaultValue: 'Instructor memberships are only allowed on clubs.',
                })}
              </p>
            ) : null}
          </FormField>

          <FormMessage message={error} />

          <Button onClick={() => void handleConfirm()} disabled={submitting}>
            {t('common.create', { defaultValue: 'Create' })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
