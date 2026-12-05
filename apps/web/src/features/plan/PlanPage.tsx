import {
  applyFilter,
  isEmptyFilter,
  uniqueSlug,
  type PlanOp,
  type Position,
} from '@schematic/schema';
import { ORIGIN_LAYOUT, ORIGIN_LOCAL, applyOps, commitLayout, readPlanDoc } from '@schematic/ydoc';
import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useStore } from 'zustand';

import { useExplorer } from '@/components/explorer/explorer-context';
import { DocumentPage } from '../document/DocumentPage';
import { NotFound, Problem, Spinner } from '@/components/ui/feedback';
import { useT } from '@/i18n';
import { downloadExport, plans } from '@/lib/api';
import { useAuth } from '@/lib/auth-store';
import { useSameItems } from '@/lib/same-items';
import { useDocumentTitle } from '@/lib/use-document-title';
import { usePlanVocabulary } from '@/lib/vocabulary';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { EdgeInspector } from './EdgeInspector';
import { HistoryPanel } from './HistoryPanel';
import { attachmentContent, attachmentMarkdown, fileTitle } from './attachments';
import { useCanvasLock } from './canvas-lock';
import { Inspector } from './Inspector';
import { PlanCanvas, type FileDropTarget, type PlanCanvasHandle } from './PlanCanvas';
import { ShareModal } from './ShareModal';
import { SourcesPanel } from './SourcesPanel';
import { VersionsPanel } from './VersionsPanel';
import { TitleBlock } from './TitleBlock';
import { usePlanDocument } from './use-plan-document';
import { useUploads } from './use-uploads';
import { usePlanUndo, useUndoKeys } from './use-undo';
import { BoardView } from './views/BoardView';
import { MatrixView } from './views/MatrixView';
import { TableView } from './views/TableView';
import { TimelineView } from './views/TimelineView';
import { usePlanView } from './views/use-plan-view';
import { ViewBar } from './views/ViewBar';

export function PlanPage() {
  const { planId = '' } = useParams();
  const user = useAuth((state) => state.user);
  const { connection, status, synced, denied } = usePlanDocument(planId, user);

  if (denied) return <NotFound subject="plan" />;
  // Which kind of plan it is is only known once its document has arrived.
  const document =
    connection !== null && synced ? connection.doc.getMap('meta').get('type') === 'document' : null;

  // Exactly the height of the pane, never more: React Flow draws into the box
  // it is given, and a box that grows with its contents is a box of no height.
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {connection === null || document === null ? (
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      ) : document ? (
        <DocumentPage planId={planId} connection={connection} status={status} />
      ) : (
        <ReactFlowProvider>
          <PlanWorkspace planId={planId} connection={connection} status={status} />
        </ReactFlowProvider>
      )}
    </div>
  );
}

function PlanWorkspace({
  planId,
  connection,
  status,
}: {
  planId: string;
  connection: NonNullable<ReturnType<typeof usePlanDocument>['connection']>;
  status: ReturnType<typeof usePlanDocument>['status'];
}) {
  const t = useT();
  const { store, doc } = connection.bound;
  // What the nodes say, not where they are: a drag moves every frame, and
  // nothing on this page reads a position, so the whole page — toolbar, panels,
  // menus — no longer draws again with each step of it.
  const parts = useStore(
    store,
    useSameItems((state) => state.nodes.map((node) => node.data.node)),
  );
  const title = useStore(store, (state) => state.title);
  const peers = useStore(store, (state) => state.peers);
  const self = useStore(store, (state) => state.self);
  const selected = useStore(store, (state) => state.selected);
  const select = useStore(store, (state) => state.select);
  const selectedEdge = useStore(store, (state) => state.selectedEdge);
  const selectEdge = useStore(store, (state) => state.selectEdge);
  const routeEdge = useStore(store, (state) => state.routeEdge);
  const edges = useStore(store, (state) => state.edges);
  const comments = useStore(store, (state) => state.comments);
  const selectComment = useStore(store, (state) => state.selectComment);

  // The project's statuses, kinds and tags: the cards are drawn with them and
  // the inspector offers them.
  const words = usePlanVocabulary(planId);
  const setVocabulary = connection.bound.setVocabulary;
  useEffect(() => setVocabulary(words.vocabulary), [setVocabulary, words.vocabulary]);

  const { setCenter, fitView } = useReactFlow();
  // A link from a document names a node: once it is drawn, it is selected and
  // framed — after the opening frame of the whole plan, not under it.
  const [search, setSearch] = useSearchParams();
  const linked = search.get('node');
  const linkedDrawn = linked !== null && parts.some((part) => part.slug === linked);
  useEffect(() => {
    if (!linkedDrawn || linked === null) return;
    let at = requestAnimationFrame(() => {
      at = requestAnimationFrame(() => {
        select(linked);
        void fitView({ nodes: [{ id: linked }], duration: 320, maxZoom: 1 });
        setSearch(
          (params) => {
            params.delete('node');
            return params;
          },
          { replace: true },
        );
      });
    });
    return () => cancelAnimationFrame(at);
  }, [linked, linkedDrawn, select, fitView, setSearch]);
  const undo = usePlanUndo(doc);
  // Locked, the plan is looked at and not changed: not on the canvas, not in
  // the inspector, not by an undo key.
  const [locked, toggleLock] = useCanvasLock();
  useUndoKeys(undo, !locked);
  // Adding a node happens on the canvas: it is made there and named on the card.
  const canvas = useRef<PlanCanvasHandle | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  // One panel at a time on the right: opening the history puts down whatever
  // was selected, and selecting something puts the history away.
  const [panel, setPanel] = useState<'history' | 'checks' | 'sources' | 'versions' | null>(null);
  const toggle = (which: NonNullable<typeof panel>) => (): void => {
    setPanel((open) => (open === which ? null : which));
    select(null);
  };
  // What the checks read: the document itself, since the canvas's edges leave
  // out the containment it draws as boxes. Read again whenever the drawing changes.
  const plan = useMemo(
    () => (panel === 'checks' ? readPlanDoc(doc).doc : null),
    [panel, doc, parts, edges],
  );
  /** Where the last jump stopped, so the button walks the notes rather than
      returning to the same one. */
  const [atNote, setAtNote] = useState(0);
  const [error, setError] = useState<unknown>(null);

  const reading = usePlanView(words.plan?.project.id ?? null);
  const { view } = reading;
  const tags = useMemo(
    () => [
      ...new Set([
        ...words.vocabulary.tags.map((tag) => tag.name),
        ...parts.flatMap((part) => part.tags),
      ]),
    ],
    [parts, words.vocabulary.tags],
  );
  const planNodes = useMemo(() => applyFilter(parts, reading.filter), [parts, reading.filter]);

  const openNotes = useMemo(() => comments.filter((comment) => !comment.resolved), [comments]);

  useDocumentTitle(title === '' ? t.plan.page.untitled : title);

  // The tree beside the canvas carries the plan's name too, and a rename on the
  // canvas — yours or anybody else's — arrives here first.
  const { renamePlan } = useExplorer();
  useEffect(() => {
    if (title !== '') renamePlan(planId, title);
  }, [renamePlan, planId, title]);

  const selectedNode = useMemo(
    () => parts.find((part) => part.slug === selected) ?? null,
    [parts, selected],
  );

  const selectedEdgeData = useMemo(
    () => edges.find((edge) => edge.id === selectedEdge)?.data?.edge ?? null,
    [edges, selectedEdge],
  );

  const apply = useCallback(
    (ops: PlanOp[]) => {
      try {
        applyOps(doc, ops, ORIGIN_LOCAL);
        setError(null);
      } catch (cause) {
        setError(cause);
      }
    },
    [doc],
  );

  /**
   * A note goes straight into the document with an empty body and opens for
   * typing. Asking for the text in a dialog first would put the note where the
   * dialog was dismissed rather than where it was asked for, and a note with
   * nothing in it yet is a perfectly ordinary thing to have on a canvas.
   */
  const addComment = (at: Position, anchor: string | null): void => {
    const id = uniqueSlug(
      `note ${new Date().toISOString().slice(11, 19).replace(/:/g, '')}`,
      comments.map((comment) => comment.id),
    );
    apply([
      {
        op: 'upsert_comment',
        comment: {
          id,
          author: self?.name ?? 'Someone',
          at: new Date().toISOString(),
          position: { x: Math.round(at.x), y: Math.round(at.y) },
          anchor,
        },
      },
    ]);
    selectComment(id);
  };

  const { uploading, upload } = useUploads(planId);

  const uploadOne = async (file: File) => attachmentContent((await upload([file]))[0]!);

  /** Files dropped on a card go into its body; dropped anywhere else they become a node there. */
  const dropFiles = async (files: File[], target: FileDropTarget): Promise<void> => {
    try {
      const stored = await upload(files);
      const markdown = stored.map(attachmentMarkdown).join('\n\n');
      if ('onto' in target) {
        // Read after the upload, so whatever was typed meanwhile is kept.
        const body = parts.find((part) => part.slug === target.onto)?.body ?? '';
        apply([
          {
            op: 'upsert_node',
            node: {
              slug: target.onto,
              body: body.trim() === '' ? markdown : `${body.trimEnd()}\n\n${markdown}`,
            },
          },
        ]);
        return;
      }
      const title = fileTitle(files[0]!.name).slice(0, 200) || files[0]!.name;
      const slug = uniqueSlug(
        title,
        parts.map((part) => part.slug),
      );
      apply([
        {
          op: 'upsert_node',
          node: {
            slug,
            title,
            body: markdown,
            position: { x: Math.round(target.position.x), y: Math.round(target.position.y) },
            pinned: true,
          },
        },
        ...(target.holder === null
          ? []
          : [
              {
                op: 'upsert_edge' as const,
                edge: { kind: 'contains' as const, from: target.holder, to: slug },
              },
            ]),
      ]);
      select(slug);
    } catch (cause) {
      setError(cause);
    }
  };

  const arrange = async (): Promise<void> => {
    // ELK is a large dependency and only the arrange button needs it, so it is
    // fetched on first use rather than shipped in the initial bundle.
    const { layoutPlan } = await import('@schematic/layout');
    const plan = readPlanDoc(doc).doc;
    const { positions, sizes, labels } = await layoutPlan(plan, { scope: 'unpinned' });
    commitLayout(doc, positions, ORIGIN_LAYOUT, sizes, labels);
  };

  const exportZip = async (): Promise<void> => {
    try {
      await downloadExport(planId, `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.zip`);
    } catch (cause) {
      setError(cause);
    }
  };

  const share = async (): Promise<void> => {
    try {
      const { token } = await plans.share(planId);
      setShareUrl(`${window.location.origin}/share/${token}`);
    } catch (cause) {
      setError(cause);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TitleBlock
        title={title === '' ? t.plan.page.untitled : title}
        nodeCount={parts.length}
        openNotes={openNotes.length}
        onNextNote={
          view !== 'canvas'
            ? undefined
            : () => {
                const next = openNotes[atNote % openNotes.length];
                setAtNote((index) => index + 1);
                if (next?.position == null) return;
                selectComment(next.id);
                void setCenter(next.position.x + 100, next.position.y + 40, { duration: 320 });
              }
        }
        peers={peers}
        self={self}
        onFollow={
          view !== 'canvas'
            ? undefined
            : (peer) => {
                if (peer.cursor == null) return;
                void setCenter(peer.cursor.x, peer.cursor.y, { duration: 320 });
              }
        }
        status={status}
        readOnly={false}
        view={view}
        onView={reading.showView}
        onAddNode={view === 'canvas' && !locked ? () => canvas.current?.addNode() : undefined}
        onArrange={locked ? undefined : () => void arrange()}
        onExport={() => void exportZip()}
        onShare={() => void share()}
        settingsHref={`/plan/${planId}/settings`}
        historyOpen={panel === 'history'}
        onHistory={toggle('history')}
        checksOpen={panel === 'checks'}
        onChecks={toggle('checks')}
        sourcesOpen={panel === 'sources'}
        onSources={toggle('sources')}
        versionsOpen={panel === 'versions'}
        onVersions={toggle('versions')}
      />

      {uploading > 0 ? (
        <div className="border-b border-rule px-3 py-2 text-xs text-ink-muted" role="status">
          {t.plan.files.uploading(uploading)}
        </div>
      ) : null}

      {(error ?? reading.saved.error) !== null ? (
        <div className="border-b border-rule px-3 py-2">
          <Problem error={error ?? reading.saved.error} />
        </div>
      ) : null}

      <div className="relative flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          {view !== 'canvas' ? (
            <ViewBar
              type={view}
              filter={reading.filter}
              onFilter={reading.setFilter}
              axes={reading.axes}
              onAxes={reading.setAxes}
              vocabulary={words.vocabulary}
              tags={tags}
              views={reading.saved.views}
              current={reading.current}
              canSave={words.canEdit}
              onOpen={reading.openSaved}
              onSave={reading.saved.save}
            />
          ) : null}
          {reading.pending ? (
            <div className="grid flex-1 place-items-center">
              <Spinner />
            </div>
          ) : view === 'table' ? (
            <TableView
              nodes={planNodes}
              vocabulary={words.vocabulary}
              selected={selected}
              filtered={!isEmptyFilter(reading.filter)}
              onSelect={select}
            />
          ) : view === 'board' ? (
            <BoardView
              nodes={planNodes}
              vocabulary={words.vocabulary}
              selected={selected}
              readOnly={locked}
              onSelect={select}
              onApplyOps={apply}
            />
          ) : view === 'timeline' ? (
            <TimelineView
              nodes={planNodes}
              vocabulary={words.vocabulary}
              selected={selected}
              onSelect={select}
            />
          ) : view === 'matrix' ? (
            <MatrixView
              nodes={planNodes}
              vocabulary={words.vocabulary}
              axes={reading.axes}
              selected={selected}
              onSelect={select}
            />
          ) : (
            <div className="min-h-0 flex-1">
              <PlanCanvas
                connection={connection}
                readOnly={locked}
                onToggleLock={toggleLock}
                onApplyOps={apply}
                undo={undo}
                onAddComment={addComment}
                handle={canvas}
                words={words}
                onError={setError}
                onDropFiles={(files, target) => void dropFiles(files, target)}
              />
            </div>
          )}
        </div>
        {selectedNode !== null ? (
          <Inspector
            doc={doc}
            node={selectedNode}
            slugs={parts.map((part) => part.slug)}
            readOnly={locked}
            awareness={connection.awareness}
            onApplyOps={apply}
            onRenamed={select}
            onClose={() => select(null)}
            onUpload={uploadOne}
            onError={setError}
            findLinks={
              words.plan === null
                ? undefined
                : (query) => plans.findLinks(words.plan!.project.id, query)
            }
            words={words}
          />
        ) : selectedEdgeData !== null ? (
          <EdgeInspector
            edge={selectedEdgeData}
            readOnly={locked}
            onApplyOps={apply}
            onStraighten={() => routeEdge(selectedEdgeData.id, [])}
            onClose={() => selectEdge(null)}
          />
        ) : panel === 'checks' && plan !== null ? (
          <DiagnosticsPanel
            plan={plan}
            vocabulary={words.vocabulary}
            vocabularyLoaded={words.loaded}
            onShow={(slug) => {
              select(slug);
              if (view === 'canvas')
                void fitView({ nodes: [{ id: slug }], duration: 320, maxZoom: 1 });
            }}
            onClose={() => setPanel(null)}
          />
        ) : panel === 'versions' ? (
          <VersionsPanel planId={planId} canEdit={words.canEdit} onClose={() => setPanel(null)} />
        ) : panel === 'sources' ? (
          <SourcesPanel planId={planId} onClose={() => setPanel(null)} />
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
