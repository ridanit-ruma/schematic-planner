import { useEffect, useState } from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { Empty, Problem, Spinner } from '@/components/ui/feedback';
import { Table, TD, TH, THead, TR } from '@/components/ui/table';
import { useT } from '@/i18n';
import { storage, type StorageFile, type StorageState } from '@/lib/api';
import { cn, formatBytes, formatWhen } from '@/lib/utils';
import { useDocumentTitle } from '@/lib/use-document-title';

/** From here on the bar warns that the limit is close. */
const NEARLY_FULL = 0.9;

/**
 * What the workspaces this account owns store, against its limit: per workspace,
 * then the files, largest first, since freeing space is what someone comes here
 * for.
 */
export function StoragePage() {
  const t = useT();
  useDocumentTitle(t.account.storage.documentTitle);
  const [state, setState] = useState<StorageState | null>(null);
  const [error, setError] = useState<unknown>(null);

  const reload = (): void => {
    storage.get().then(setState).catch(setError);
  };
  useEffect(reload, []);

  const remove = async (file: StorageFile): Promise<void> => {
    try {
      await storage.remove(file.token);
      reload();
    } catch (cause) {
      setError(cause);
    }
  };

  if (state === null) {
    return error !== null ? (
      <Problem error={error} />
    ) : (
      <div className="grid py-12 place-items-center">
        <Spinner />
      </div>
    );
  }

  const share = state.limit === 0 ? 1 : Math.min(1, state.used / state.limit);
  const files = [...state.files].sort((a, b) => b.size - a.size);

  return (
    <>
      <p className="max-w-prose text-sm text-ink-muted">{t.account.storage.intro}</p>

      <section className="rounded-lg border border-rule bg-surface-2 p-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-sm font-medium text-ink">
            {t.account.storage.used(formatBytes(state.used), formatBytes(state.limit))}
            {state.tier === null ? null : (
              <span className="ml-2 text-xs font-normal text-ink-muted">
                {t.account.storage.tier(state.tier.name)}
              </span>
            )}
          </h2>
          <span className="text-xs text-ink-muted">{Math.round(share * 100)}%</span>
        </div>
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-surface-3"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={state.limit}
          aria-valuenow={state.used}
          aria-label={t.account.storage.documentTitle}
        >
          <div
            className={cn('h-full rounded-full', share >= NEARLY_FULL ? 'bg-danger' : 'bg-accent')}
            style={{ width: `${share * 100}%` }}
          />
        </div>
        {share >= NEARLY_FULL ? (
          <p className="mt-2 text-xs text-danger">{t.account.storage.nearlyFull}</p>
        ) : null}
      </section>

      {error !== null ? <Problem error={error} /> : null}

      {state.workspaces.length === 0 ? null : (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-ink">{t.account.storage.workspacesTitle}</h2>
          <Table>
            <THead>
              <TH>{t.account.storage.columns.workspace}</TH>
              <TH className="w-24" align="right">
                {t.account.storage.columns.plans}
              </TH>
              <TH className="w-28" align="right" hide="sm">
                {t.account.storage.columns.history}
              </TH>
              <TH className="w-24" align="right" hide="sm">
                {t.account.storage.columns.files}
              </TH>
            </THead>
            <tbody>
              {state.workspaces.map((workspace) => (
                <TR key={workspace.id}>
                  <TD className="truncate text-ink">{workspace.name}</TD>
                  <TD align="right" className="text-xs text-ink-muted">
                    {formatBytes(workspace.plans)}
                  </TD>
                  <TD align="right" className="text-xs text-ink-muted" hide="sm">
                    {formatBytes(workspace.history)}
                  </TD>
                  <TD align="right" className="text-xs text-ink-muted" hide="sm">
                    {formatBytes(workspace.files)}
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        </section>
      )}

      <h2 className="text-sm font-medium text-ink">{t.account.storage.filesTitle}</h2>
      {files.length === 0 ? (
        <Empty title={t.account.storage.empty.title} body={t.account.storage.empty.body} />
      ) : (
        <Table>
          <THead>
            <TH>{t.account.storage.columns.file}</TH>
            <TH className="w-40" hide="md">
              {t.account.storage.columns.plan}
            </TH>
            <TH className="w-20" align="right">
              {t.account.storage.columns.size}
            </TH>
            <TH className="w-24" align="right" hide="sm">
              {t.account.storage.columns.added}
            </TH>
            <TH className="w-20" align="right">
              <span className="sr-only">{t.account.storage.columns.actions}</span>
            </TH>
          </THead>
          <tbody>
            {files.map((file) => (
              <TR key={file.token}>
                <TD className="text-ink">
                  <a
                    href={file.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate hover:underline"
                  >
                    {file.name}
                  </a>
                </TD>
                <TD className="text-xs text-ink-muted" hide="md">
                  {file.planTrashed ? (
                    <span className="block truncate">
                      {t.account.storage.inTrash(file.planTitle)}
                    </span>
                  ) : (
                    <Link to={`/plan/${file.planId}`} className="block truncate hover:underline">
                      {file.planTitle}
                    </Link>
                  )}
                </TD>
                <TD align="right" className="text-xs text-ink-muted">
                  {formatBytes(file.size)}
                </TD>
                <TD align="right" className="text-xs text-ink-muted" hide="sm">
                  {formatWhen(file.createdAt)}
                </TD>
                <TD align="right">
                  <Button size="sm" variant="ghost" onClick={() => void remove(file)}>
                    {t.account.storage.remove}
                  </Button>
                </TD>
              </TR>
            ))}
          </tbody>
        </Table>
      )}
      <p className="text-xs text-ink-faint">{t.account.storage.removeNote}</p>
    </>
  );
}
