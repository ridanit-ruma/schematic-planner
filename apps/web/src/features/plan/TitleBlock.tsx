import type { Presence } from '@schematic/ydoc';
import {
  CalendarDays,
  Clock,
  Columns3,
  Crosshair,
  Download,
  FileSymlink,
  Grid3x3,
  History,
  Link2,
  ListChecks,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Settings,
  Table2,
  Wand2,
  Workflow,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router';

import { Button } from '@/components/ui/button';
import { DropdownAction, DropdownMenu } from '@/components/ui/dropdown-menu';
import { Tooltip } from '@/components/ui/tooltip';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import type { ConnectionStatus } from './use-plan-document';
import { PLAN_VIEWS, type PlanView } from './views/plan-view';

/**
 * The title block of an engineering drawing: what the sheet is, what state it is
 * in, and who is working on it. It reads left to right and does not move.
 *
 * Only what is done to the drawing over and over stays on the row, which is
 * adding. Everything else is one menu, at every width: a row that rearranges
 * itself three times between a phone and a desk is three rows to learn.
 *
 * Arranging is in the menu rather than on the row because it is a way out of a
 * mess, not a step in the work — the server already places whatever arrives
 * without a position of its own.
 */
export function TitleBlock({
  title,
  nodeCount,
  openNotes,
  onNextNote,
  peers,
  self,
  onFollow,
  status,
  readOnly,
  view,
  onView,
  onAddNode,
  onArrange,
  onExport,
  onShare,
  historyOpen,
  onHistory,
  checksOpen,
  onChecks,
  sourcesOpen,
  onSources,
  versionsOpen,
  onVersions,
  settingsHref,
}: {
  title: string;
  nodeCount: number;
  /** How many notes on this plan are still open. */
  openNotes?: number;
  /** Takes the viewport to the next open note, in the order they were left. */
  onNextNote?: () => void;
  peers: Presence[];
  /** Your own entry on the awareness channel, so the row can include you. */
  self: Presence | null;
  /** Takes the viewport to where that person is working. */
  onFollow?: (peer: Presence) => void;
  status: ConnectionStatus;
  readOnly: boolean;
  /** Which way the plan is being looked at. No switch is offered without `onView`. */
  view?: PlanView;
  onView?: (view: PlanView) => void;
  /** Nodes are added on the canvas; without this the button is not offered. */
  onAddNode?: () => void;
  /** Absent while the canvas is locked: arranging moves every node. */
  onArrange?: () => void;
  onExport: () => void;
  onShare: () => void;
  historyOpen: boolean;
  onHistory: () => void;
  /** The structural checks; not offered without `onChecks`. */
  checksOpen?: boolean;
  onChecks?: () => void;
  /** What the plan was written from; not offered without `onSources`. */
  sourcesOpen?: boolean;
  onSources?: () => void;
  /** Earlier states of the plan to go back to; not offered without `onVersions`. */
  versionsOpen?: boolean;
  onVersions?: () => void;
  /** Where the plan's own settings live. The title is the way in. */
  settingsHref?: string;
}) {
  const t = useT();
  // In-app navigation, not a page load: a load mid-refresh drops the response
  // that carries the rotated session cookie.
  const navigate = useNavigate();
  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-b border-rule bg-surface px-2 sm:gap-3 sm:px-3">
      <ConnectionLight status={status} />

      {/* The name is the control for the thing it names, the way the workspace
          name in the trail is. */}
      {settingsHref === undefined ? (
        <h1 className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{title}</h1>
      ) : (
        <h1 className="min-w-0 flex-1 truncate">
          <Tooltip content={t.plan.titleBlock.planSettings}>
            <Link
              to={settingsHref}
              className="rounded-md px-1.5 py-1 text-sm font-medium text-ink transition-colors hover:bg-surface-2"
            >
              {title}
            </Link>
          </Tooltip>
        </h1>
      )}

      <PlanSize count={nodeCount} />

      {openNotes === undefined || openNotes === 0 || onNextNote === undefined ? null : (
        <Tooltip content={t.plan.titleBlock.nextNote}>
          <button
            type="button"
            aria-label={t.plan.titleBlock.nextNote}
            onClick={onNextNote}
            className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs text-collab transition-colors hover:bg-surface-2"
          >
            <MessageSquare className="size-3.5" />
            {openNotes}
          </button>
        </Tooltip>
      )}

      <Here peers={peers} self={self} onFollow={onFollow} />

      {view === undefined || onView === undefined ? null : (
        <ViewSwitch view={view} onView={onView} />
      )}

      {readOnly || onAddNode === undefined ? null : (
        <div className="flex items-center gap-1">
          <Tooltip content={t.plan.titleBlock.addNode}>
            <Button size="sm" variant="ghost" onClick={onAddNode}>
              <Plus className="size-3.5" />
              <span className="hidden lg:inline">{t.plan.titleBlock.addNode}</span>
            </Button>
          </Tooltip>
        </div>
      )}

      <DropdownMenu
        align="end"
        trigger={
          <button
            type="button"
            aria-label={t.plan.titleBlock.planActions}
            className="grid size-7 place-items-center rounded-md text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink focus:outline-none"
          >
            <MoreHorizontal className="size-4" />
          </button>
        }
      >
        {readOnly ? null : (
          <>
            {onArrange === undefined ? null : (
              <DropdownAction onSelect={onArrange}>
                <Wand2 className="size-3.5 text-ink-faint" />
                {t.plan.titleBlock.arrange}
              </DropdownAction>
            )}
            <DropdownAction onSelect={onShare}>
              <Link2 className="size-3.5 text-ink-faint" />
              {t.plan.titleBlock.share}
            </DropdownAction>
          </>
        )}
        <DropdownAction onSelect={onHistory}>
          <Clock className="size-3.5 text-ink-faint" />
          {historyOpen ? t.plan.titleBlock.hideHistory : t.plan.titleBlock.history}
        </DropdownAction>
        {onVersions === undefined ? null : (
          <DropdownAction onSelect={onVersions}>
            <History className="size-3.5 text-ink-faint" />
            {versionsOpen === true ? t.plan.versions.hide : t.plan.versions.open}
          </DropdownAction>
        )}
        {onChecks === undefined ? null : (
          <DropdownAction onSelect={onChecks}>
            <ListChecks className="size-3.5 text-ink-faint" />
            {checksOpen === true ? t.plan.diagnostics.hide : t.plan.diagnostics.open}
          </DropdownAction>
        )}
        {onSources === undefined ? null : (
          <DropdownAction onSelect={onSources}>
            <FileSymlink className="size-3.5 text-ink-faint" />
            {sourcesOpen === true ? t.plan.sources.hide : t.plan.sources.open}
          </DropdownAction>
        )}
        <DropdownAction onSelect={onExport}>
          <Download className="size-3.5 text-ink-faint" />
          {t.plan.titleBlock.export}
        </DropdownAction>
        {settingsHref === undefined ? null : (
          <DropdownAction onSelect={() => void navigate(settingsHref)}>
            <Settings className="size-3.5 text-ink-faint" />
            {t.plan.titleBlock.planSettings}
          </DropdownAction>
        )}
      </DropdownMenu>
    </header>
  );
}

const VIEW_ICONS = {
  canvas: Workflow,
  table: Table2,
  board: Columns3,
  timeline: CalendarDays,
  matrix: Grid3x3,
} as const;

/** One button per view, pressed for the one on screen. */
function ViewSwitch({ view, onView }: { view: PlanView; onView: (view: PlanView) => void }) {
  const t = useT();
  return (
    <div
      role="group"
      aria-label={t.plan.views.switchView}
      className="flex shrink-0 items-center rounded-md border border-rule p-0.5"
    >
      {PLAN_VIEWS.map((one) => {
        const Icon = VIEW_ICONS[one];
        return (
          <Tooltip key={one} content={t.plan.views[one]}>
            <button
              type="button"
              aria-label={t.plan.views[one]}
              aria-pressed={one === view}
              onClick={() => onView(one)}
              className={cn(
                'grid size-6 place-items-center rounded-sm transition-colors',
                one === view ? 'bg-surface-3 text-ink' : 'text-ink-muted hover:text-ink',
              )}
            >
              <Icon className="size-3.5" />
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}

/**
 * Who is in the room, you included.
 *
 * Alone, this is one quiet tile rather than nothing: a collaborative canvas that
 * shows no one until somebody else arrives gives no way to tell "nobody else is
 * here" from "this is not connected". The list behind it is how you get to
 * them — a name without a way to reach the work it is doing is decoration.
 */
function Here({
  peers,
  self,
  onFollow,
}: {
  peers: Presence[];
  self: Presence | null;
  onFollow?: (peer: Presence) => void;
}) {
  const t = useT();
  const everyone = [...(self === null ? [] : [self]), ...peers];
  if (everyone.length === 0) return null;

  const label =
    peers.length === 0 ? t.plan.titleBlock.onlyYou : t.plan.titleBlock.peopleHere(everyone.length);

  return (
    <DropdownMenu
      align="end"
      trigger={
        <button
          type="button"
          aria-label={label}
          className="hidden shrink-0 items-center -space-x-1 rounded-md px-0.5 py-1 transition-colors hover:bg-surface-2 sm:flex"
        >
          {everyone.slice(0, 4).map((peer) => (
            <Face key={peer.userId} peer={peer} you={peer === self} />
          ))}
          {everyone.length > 4 ? (
            <span className="pl-2.5 text-xs text-ink-muted">+{everyone.length - 4}</span>
          ) : null}
        </button>
      }
    >
      {everyone.map((peer) => {
        const you = peer === self;
        const reachable = !you && peer.cursor != null && onFollow !== undefined;
        return (
          <DropdownAction
            key={peer.userId}
            disabled={!reachable}
            onSelect={() => reachable && onFollow(peer)}
          >
            <Face peer={peer} you={you} />
            <span className="flex-1 truncate">{peer.name}</span>
            {you ? (
              <span className="text-xs text-ink-faint">{t.plan.titleBlock.you}</span>
            ) : reachable ? (
              <Crosshair className="size-3.5 text-ink-faint" />
            ) : null}
          </DropdownAction>
        );
      })}
    </DropdownMenu>
  );
}

function Face({ peer, you }: { peer: Presence; you: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-5 shrink-0 place-items-center rounded-sm border text-2xs font-medium text-white',
        you ? 'border-accent' : 'border-surface',
      )}
      style={{ background: peer.color }}
    >
      {peer.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/**
 * How big the drawing is — one number, no breakdown. What each node is up to is
 * written on the node itself; a tally of six colours up here only competes with
 * the canvas that already says it.
 */
export function PlanSize({ count }: { count: number }) {
  const t = useT();
  if (count === 0) return null;
  return (
    <span className="hidden shrink-0 text-xs text-ink-muted sm:inline">
      {t.plan.titleBlock.nodeCount(count)}
    </span>
  );
}

/**
 * Freshness is an indicator, not a sentence. A label that rewrote itself every
 * second would blink at the edge of vision and read as a fault.
 */
function ConnectionLight({ status }: { status: ConnectionStatus }) {
  const t = useT();
  const label = {
    connected: t.plan.titleBlock.connected,
    connecting: t.plan.titleBlock.connecting,
    disconnected: t.plan.titleBlock.disconnected,
  }[status];

  return (
    <Tooltip content={label}>
      <span className="flex items-center">
        <span
          className={cn(
            'size-2 rounded-full',
            status === 'connected' && 'bg-status-done',
            status === 'connecting' && 'bg-status-progress',
            status === 'disconnected' && 'bg-status-blocked',
          )}
        />
        <span className="sr-only">{label}</span>
      </span>
    </Tooltip>
  );
}
