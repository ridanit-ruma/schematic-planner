import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { DropdownAction } from '@/components/ui/dropdown-menu';
import { Problem, Spinner } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { RowMenu } from '@/components/ui/row-menu';
import { Table, TD, TH, THead, TR } from '@/components/ui/table';
import { useT } from '@/i18n';
import { admin, type StorageTier } from '@/lib/api';
import { useLiveList } from '@/lib/use-live-list';
import { formatBytes } from '@/lib/utils';
import { useDocumentTitle } from '@/lib/use-document-title';

const MB = 1024 ** 2;

/** What the editing modal is doing: making a tier, or changing one. */
type Editing = { tier: StorageTier | null; name: string; limitMb: string; isDefault: boolean };

/**
 * The storage tiers accounts are put in. Billing, when it exists, moves an
 * account between these; until then the instance owner does.
 */
export function TiersPage() {
  const t = useT();
  const m = t.admin.tiers;
  useDocumentTitle(m.documentTitle);
  const [tiers, setTiers] = useState<StorageTier[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<StorageTier | null>(null);

  const reload = (): void => {
    admin.tiers().then(setTiers).catch(setError);
  };
  useLiveList(reload, []);

  const act = async (work: () => Promise<unknown>): Promise<void> => {
    try {
      await work();
      setError(null);
      setEditing(null);
      setRemoving(null);
      reload();
    } catch (cause) {
      setError(cause);
    }
  };

  if (tiers === null && error === null) {
    return (
      <div className="grid py-24 place-items-center">
        <Spinner />
      </div>
    );
  }

  const save = (draft: Editing): void => {
    const mb = Number(draft.limitMb);
    const name = draft.name.trim();
    if (name === '' || draft.limitMb === '' || !Number.isFinite(mb) || mb < 0) return;
    const input = { name, limitBytes: Math.round(mb * MB), isDefault: draft.isDefault };
    void act(() =>
      draft.tier === null ? admin.createTier(input) : admin.updateTier(draft.tier.id, input),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <p className="max-w-prose text-sm text-ink-muted">{m.intro}</p>
        <Button
          className="shrink-0"
          onClick={() => setEditing({ tier: null, name: '', limitMb: '', isDefault: false })}
        >
          {m.add}
        </Button>
      </div>

      {error !== null ? <Problem error={error} /> : null}

      <Table>
        <THead>
          <TH>{m.columns.name}</TH>
          <TH className="w-32" align="right">
            {m.columns.limit}
          </TH>
          <TH className="w-24" align="right">
            {m.columns.accounts}
          </TH>
          <TH className="w-10" align="right">
            <span className="sr-only">{t.admin.actions}</span>
          </TH>
        </THead>
        <tbody>
          {(tiers ?? []).map((tier) => (
            <TR key={tier.id}>
              <TD>
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-medium text-ink">{tier.name}</span>
                  {tier.isDefault ? (
                    <span className="rail-heading shrink-0 rounded-sm border border-rule px-1">
                      {m.default}
                    </span>
                  ) : null}
                </span>
              </TD>
              <TD align="right" className="text-xs text-ink-muted">
                {formatBytes(tier.limitBytes)}
              </TD>
              <TD align="right" className="text-xs text-ink-muted">
                {tier.accounts}
              </TD>
              <TD align="right">
                <span className="flex justify-end">
                  <RowMenu label={tier.name}>
                    <DropdownAction
                      onSelect={() =>
                        setEditing({
                          tier,
                          name: tier.name,
                          limitMb: String(Math.round(tier.limitBytes / MB)),
                          isDefault: tier.isDefault,
                        })
                      }
                    >
                      {m.edit}
                    </DropdownAction>
                    <DropdownAction
                      tone="danger"
                      disabled={tier.isDefault}
                      onSelect={() => setRemoving(tier)}
                    >
                      {m.remove}
                    </DropdownAction>
                  </RowMenu>
                </span>
              </TD>
            </TR>
          ))}
        </tbody>
      </Table>
      <p className="text-xs text-ink-faint">{m.defaultLocked}</p>

      <Modal
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing?.tier == null ? m.newTitle : m.editTitle(editing.tier.name)}
      >
        {editing === null ? null : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              save(editing);
            }}
          >
            <Field label={m.nameLabel}>
              {(id) => (
                <Input
                  id={id}
                  maxLength={60}
                  required
                  value={editing.name}
                  onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                />
              )}
            </Field>
            <Field label={m.limitLabel}>
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  required
                  value={editing.limitMb}
                  onChange={(event) => setEditing({ ...editing, limitMb: event.target.value })}
                />
              )}
            </Field>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="accent-accent"
                checked={editing.isDefault}
                // The default can only be moved to another tier, never just removed.
                disabled={editing.tier?.isDefault === true}
                onChange={(event) => setEditing({ ...editing, isDefault: event.target.checked })}
              />
              {m.makeDefault}
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                {t.common.cancel}
              </Button>
              <Button type="submit">{t.common.save}</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={m.removeTitle(removing?.name ?? '')}
        description={m.removeDescription}
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRemoving(null)}>
            {t.common.cancel}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (removing !== null) void act(() => admin.deleteTier(removing.id));
            }}
          >
            {m.remove}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
