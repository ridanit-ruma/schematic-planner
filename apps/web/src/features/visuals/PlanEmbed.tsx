import type { PlanDoc } from '@schematic/schema';
import { initializePlan } from '@schematic/ydoc';
import { ReactFlowProvider } from '@xyflow/react';
import { ArrowUpRight, FileText, Workflow } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import * as Y from 'yjs';

import { useT } from '@/i18n';
import { currentAccessToken, plans } from '@/lib/api';
import { vocabularies } from '@/lib/vocabulary';

import { PlanCanvas } from '../plan/PlanCanvas';
import { createPlanStore } from '../plan/plan-store';
import type { PlanConnection } from '../plan/use-plan-document';
import { useShown } from './use-shown';

/** `/plan/<id>`, optionally with `?node=…`: the plan an embed shows. */
const EMBED = /^\/plan\/([A-Za-z0-9_-]+)(?:\?[^\s]*)?$/;

/** The plan an image source points at, when it points at one. */
export function embeddedPlanId(src: string): string | null {
  return EMBED.exec(src)?.[1] ?? null;
}

const HEIGHT = 420;

/**
 * A plan inside a document, read-only and live as of when it was opened: the
 * same canvas its members see, its parts arriving as they do there. Loaded
 * only once it is scrolled to. A shared link has no session and must never
 * show another plan, so it shows where the plan would be instead.
 */
export function PlanEmbed({ planId, title }: { planId: string; title: string }) {
  const t = useT();
  const [ref, shown] = useShown<HTMLDivElement>();
  const [doc, setDoc] = useState<PlanDoc | null>(null);
  const [failed, setFailed] = useState(false);
  const signedIn = currentAccessToken() !== null;

  useEffect(() => {
    if (!shown || !signedIn) return;
    let current = true;
    plans
      .read(planId)
      .then((found) => current && setDoc(found))
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [shown, signedIn, planId]);

  const name = doc?.title ?? title;
  return (
    <div
      ref={ref}
      className="my-4 overflow-hidden rounded-lg border border-rule bg-surface"
      contentEditable={false}
    >
      <div className="flex h-9 items-center gap-2 border-b border-rule px-3 text-xs">
        {doc?.type === 'document' ? (
          <FileText className="size-3.5 text-ink-faint" />
        ) : (
          <Workflow className="size-3.5 text-ink-faint" />
        )}
        <span className="min-w-0 flex-1 truncate font-medium text-ink">{name}</span>
        {signedIn ? (
          <Link
            to={`/plan/${planId}`}
            className="flex items-center gap-1 text-ink-muted hover:text-ink"
          >
            {t.editor.visuals.embedOpen}
            <ArrowUpRight className="size-3.5" />
          </Link>
        ) : null}
      </div>
      {!signedIn ? (
        <EmbedNote text={t.editor.visuals.locked} />
      ) : failed ? (
        <EmbedNote text={t.editor.visuals.planMissing} />
      ) : doc === null ? (
        <div style={{ height: HEIGHT }} />
      ) : doc.type === 'document' ? (
        <EmbedNote text={t.editor.visuals.embedDocument} />
      ) : (
        <div style={{ height: HEIGHT }}>
          <EmbeddedCanvas plan={doc} />
        </div>
      )}
    </div>
  );
}

function EmbedNote({ text }: { text: string }) {
  return <p className="px-3 py-6 text-center text-xs text-ink-muted">{text}</p>;
}

function EmbeddedCanvas({ plan }: { plan: PlanDoc }) {
  const connection = useMemo<PlanConnection>(() => {
    const ydoc = new Y.Doc();
    initializePlan(ydoc, plan);
    return {
      doc: ydoc,
      bound: createPlanStore(ydoc),
      publishDrag: () => undefined,
      publishCursor: () => undefined,
    };
  }, [plan]);

  useEffect(() => () => connection.bound.destroy(), [connection]);

  // Drawn in its project's own colours, as it is on its own page.
  useEffect(() => {
    let current = true;
    vocabularies
      .forPlan(plan.id)
      .then((found) => current && connection.bound.setVocabulary(found.vocabulary))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [connection, plan.id]);

  return (
    <ReactFlowProvider>
      <PlanCanvas connection={connection} readOnly embedded onApplyOps={() => undefined} />
    </ReactFlowProvider>
  );
}
