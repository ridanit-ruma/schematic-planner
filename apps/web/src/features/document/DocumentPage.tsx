import { documentFragment } from '@schematic/ydoc';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useStore } from 'zustand';

import { useExplorer } from '@/components/explorer/explorer-context';
import { Problem } from '@/components/ui/feedback';
import { useT } from '@/i18n';
import { downloadExport, plans } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useDocumentTitle } from '@/lib/use-document-title';
import { usePlanVocabulary } from '@/lib/vocabulary';
import { attachmentContent } from '../plan/attachments';
import { BodyEditor } from '../plan/editor/BodyEditor';
import { HistoryPanel } from '../plan/HistoryPanel';
import { ShareModal } from '../plan/ShareModal';
import { TitleBlock } from '../plan/TitleBlock';
import type { usePlanDocument } from '../plan/use-plan-document';
import { useUploads } from '../plan/use-uploads';
import { VersionsPanel } from '../plan/VersionsPanel';
import { readOutline, type Outline } from './outline';

type Connection = NonNullable<ReturnType<typeof usePlanDocument>['connection']>;

/**
 * A document plan: one long Markdown text, written together in the same block
 * editor a node's body uses, with its headings and its tasks kept beside it.
 */
export function DocumentPage({
  planId,
  connection,
  status,
}: {
  planId: string;
  connection: Connection;
  status: ReturnType<typeof usePlanDocument>['status'];
}) {
  const t = useT();
  const { store, doc } = connection.bound;
  const title = useStore(store, (state) => state.title);
  const peers = useStore(store, (state) => state.peers);
  const self = useStore(store, (state) => state.self);
  const words = usePlanVocabulary(planId);
  const fragment = documentFragment(doc);
  const outline = useOutline(fragment);
  const page = useRef<HTMLDivElement | null>(null);

  const [panel, setPanel] = useState<'history' | 'versions' | null>(null);
  const toggle = (which: NonNullable<typeof panel>) => () =>
    setPanel((open) => (open === which ? null : which));
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const { uploading, upload } = useUploads(planId);

  const shown = title === '' ? t.plan.page.untitled : title;
  useDocumentTitle(shown);
  const { renamePlan } = useExplorer();
  useEffect(() => {
    if (title !== '') renamePlan(planId, title);
  }, [renamePlan, planId, title]);

  /** The heading's block, found by its place among the editor's blocks. */
  const goTo = (index: number): void => {
    const block = page.current?.querySelector('.ProseMirror')?.children[index];
    block?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TitleBlock
        title={shown}
        nodeCount={0}
        peers={peers}
        self={self}
        status={status}
        readOnly={false}
        onExport={() =>
          void downloadExport(
            planId,
            `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.zip`,
          ).catch(setError)
        }
        onShare={() =>
          void plans
            .share(planId)
            .then(({ token }) => setShareUrl(`${window.location.origin}/share/${token}`))
            .catch(setError)
        }
        settingsHref={`/plan/${planId}/settings`}
        historyOpen={panel === 'history'}
        onHistory={toggle('history')}
        versionsOpen={panel === 'versions'}
        onVersions={toggle('versions')}
      />

      {uploading > 0 ? (
        <div className="border-b border-rule px-3 py-2 text-xs text-ink-muted" role="status">
          {t.plan.files.uploading(uploading)}
        </div>
      ) : null}
      {error !== null ? (
        <div className="border-b border-rule px-3 py-2">
          <Problem error={error} />
        </div>
      ) : null}

      <div className="relative flex min-h-0 flex-1">
        <div ref={page} className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex max-w-5xl gap-10 px-6 py-10">
            <article className="min-w-0 flex-1">
              <BodyEditor
                fragment={fragment}
                awareness={connection.awareness}
                editable
                className="document-editor"
                onUpload={async (file) => attachmentContent((await upload([file]))[0]!)}
                onError={setError}
                findNodes={
                  words.plan === null
                    ? undefined
                    : (query) => plans.findNodes(words.plan!.project.id, query)
                }
              />
            </article>
            <OutlineAside outline={outline} onGo={goTo} />
          </div>
        </div>
        {panel === 'versions' ? (
          <VersionsPanel planId={planId} canEdit={words.canEdit} onClose={() => setPanel(null)} />
        ) : panel === 'history' ? (
          <HistoryPanel
            planId={planId}
            vocabulary={words.vocabulary}
            onClose={() => setPanel(null)}
          />
        ) : null}
      </div>

      <ShareModal planId={planId} url={shareUrl} onClose={() => setShareUrl(null)} />
    </div>
  );
}

/** The outline, read again whenever the document changes. */
function useOutline(fragment: ReturnType<typeof documentFragment>): Outline {
  const cache = useRef<Outline | null>(null);
  return useSyncExternalStore(
    (changed) => {
      const observer = (): void => {
        cache.current = null;
        changed();
      };
      fragment.observeDeep(observer);
      return () => fragment.unobserveDeep(observer);
    },
    () => (cache.current ??= readOutline(fragment)),
  );
}

function OutlineAside({ outline, onGo }: { outline: Outline; onGo: (index: number) => void }) {
  const t = useT();
  const { headings, tasks } = outline;
  const top = Math.min(...headings.map((heading) => heading.level));
  return (
    <aside className="sticky top-0 hidden w-56 shrink-0 self-start lg:block">
      <h2 className="mb-2 font-mono text-[11px] tracking-wider text-ink-faint uppercase">
        {t.plan.document.outline}
      </h2>
      {tasks.total > 0 ? (
        <div className="mb-4">
          <p className="mb-1 text-xs text-ink-muted">
            {t.plan.document.tasks(tasks.done, tasks.total)}
          </p>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={tasks.total}
            aria-valuenow={tasks.done}
            className="h-1 overflow-hidden rounded-full bg-surface-2"
          >
            <div
              className="h-full bg-accent"
              style={{ width: `${(100 * tasks.done) / tasks.total}%` }}
            />
          </div>
        </div>
      ) : null}
      {headings.length === 0 ? (
        <p className="text-xs text-ink-faint">{t.plan.document.noHeadings}</p>
      ) : (
        <nav className="flex flex-col">
          {headings.map((heading) => (
            <button
              key={heading.index}
              type="button"
              onClick={() => onGo(heading.index)}
              className={cn(
                'truncate rounded px-1.5 py-1 text-left text-xs text-ink-muted hover:bg-surface-2 hover:text-ink',
                heading.level === top && 'font-medium text-ink',
              )}
              style={{ paddingLeft: `${0.375 + (heading.level - top) * 0.75}rem` }}
            >
              {heading.text}
            </button>
          ))}
        </nav>
      )}
    </aside>
  );
}
