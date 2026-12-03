import { z } from 'zod';

import { SLUG_MAX_LENGTH, SLUG_PATTERN } from './slug.js';

export const PLAN_DOC_VERSION = 1;

/**
 * The kinds and statuses every project starts with. A project's vocabulary may
 * add others, so a node's `kind` and `status` are any string: these are the ids
 * of the defaults, not a closed list. See `vocabulary.ts`.
 */
export const planNodeKinds = ['feature', 'task', 'decision', 'note', 'group'] as const;
export type PlanNodeKind = (typeof planNodeKinds)[number];

export const planNodeStatuses = [
  'idea',
  'planned',
  'in_progress',
  'blocked',
  'done',
  'dropped',
] as const;
export type PlanNodeStatus = (typeof planNodeStatuses)[number];

/**
 * `flows_to` is the one that draws the system: control or data moves from one
 * node to the next, in the direction it actually moves. A request and its reply
 * are two of them, pointing opposite ways.
 *
 * `contains` nests one node inside another and becomes directory structure on
 * export. `depends_on` orders siblings and becomes the numeric filename prefix —
 * it says what must exist first, which is not the same as what calls what.
 * `relates_to` is a plain association carrying no structural meaning.
 */
export const planEdgeKinds = ['flows_to', 'contains', 'depends_on', 'relates_to'] as const;
export type PlanEdgeKind = (typeof planEdgeKinds)[number];

/** A kind or status as a node stores it: an id from some project's vocabulary. */
export const vocabularyValueSchema = z.string().min(1).max(40);

export const slugSchema = z
  .string()
  .min(1)
  .max(SLUG_MAX_LENGTH)
  .regex(SLUG_PATTERN, 'must be lowercase alphanumeric words joined by single hyphens');

/** As many bends as a line may be given by hand. */
export const WAYPOINT_MAX = 8;

export const positionSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});
export type Position = z.infer<typeof positionSchema>;

export const sizeSchema = z.object({
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
});

/** Keys this product owns in exported frontmatter, and will not be shadowed. */
export const RESERVED_META_KEYS: ReadonlySet<string> = new Set([
  'slug',
  'title',
  'kind',
  'status',
  'tags',
  'flows_to',
  'depends_on',
  'contains',
  'related',
  'pinned',
  'position',
]);

export const metaSchema = z
  .record(z.string().min(1).max(64), z.string().max(500))
  .default({})
  .refine((meta) => Object.keys(meta).length <= 30, {
    message: 'at most 30 extra frontmatter keys',
  })
  .refine((meta) => Object.keys(meta).every((key) => !RESERVED_META_KEYS.has(key)), {
    message: 'that key is written by the export itself',
  });

export const planNodeSchema = z.object({
  slug: slugSchema,
  /**
   * An id from the project's vocabulary. Not checked against it here: a node
   * whose kind the project does not know is drawn as unknown, not discarded.
   */
  kind: vocabularyValueSchema.default('task'),
  title: z.string().min(1).max(200),
  body: z.string().max(100_000).default(''),
  status: vocabularyValueSchema.default('idea'),
  /** `null` means "unplaced" — layout is free to position it. */
  position: positionSchema.nullable().default(null),
  /** Set when a human has moved the node. Auto-layout must not touch it. */
  pinned: z.boolean().default(false),
  size: sizeSchema.nullable().default(null),
  tags: z.array(z.string().min(1).max(40)).max(20).default([]),
  /**
   * Frontmatter this product has no opinion about, carried through untouched.
   *
   * A vault written by a person has keys of its own -- `owner`, `reviewed`, a
   * status vocabulary that is not this one's -- and without somewhere to put
   * them an import has to throw them away and a round trip cannot be a round
   * trip. Nothing reads these; the export writes them back beside the fields it
   * does understand, and never over one of them.
   */
  meta: metaSchema,
});
export type PlanNode = z.infer<typeof planNodeSchema>;

/**
 * Edge identity is derived from its endpoints rather than generated, so the same
 * relationship submitted twice collapses to one edge instead of duplicating.
 *
 * What triggers a flow is part of that identity: one screen may reach the same
 * endpoint from two different buttons, and those are two flows, not one.
 */
export function edgeId(
  kind: PlanEdgeKind,
  from: string,
  to: string,
  via: string | null = null,
): string {
  const trigger = via === null || via.trim() === '' ? '' : `#${fingerprint(via)}`;
  return `${kind}:${from}>${to}${trigger}`;
}

/** A short, stable stand-in for a trigger, so an id stays inside its limit. */
function fingerprint(value: string): string {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return (hash >>> 0).toString(36);
}

/** The sides of a box a line can leave or reach. */
export const EDGE_SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type EdgeSide = (typeof EDGE_SIDES)[number];

export const planEdgeSchema = z.object({
  id: z.string().min(1).max(160),
  kind: z.enum(planEdgeKinds).default('depends_on'),
  from: slugSchema,
  to: slugSchema,
  label: z.string().max(120).nullable().default(null),
  /** What sets this flow off: a click, a route change, a request, a timer. */
  via: z.string().max(200).nullable().default(null),
  /** What travels along it: a payload, a record, an event, a return value. */
  carries: z.string().max(400).nullable().default(null),
  /**
   * Where the writing on the line goes. Layout output, like a node's position:
   * the midpoint of a path is where every parallel line puts its note, and in a
   * busy corridor they land on top of each other. `null` means nobody has laid
   * this out yet, and the drawing falls back to the midpoint.
   */
  labelPosition: positionSchema.nullable().default(null),
  /**
   * Bends the line is made to pass through, in order, in canvas coordinates.
   *
   * Unlike every other geometry here these are only ever put there by a person
   * dragging the line: the router draws the shortest sensible path and has no
   * opinion worth storing, so an empty list is not "not laid out yet" but "no
   * bend asked for". That is why nothing on the server clears them.
   *
   * Capped because a line is a line. Past a handful of bends the picture is
   * being drawn rather than read, and the honest answer is another node.
   */
  waypoints: z.array(positionSchema).max(WAYPOINT_MAX).default([]),
  /**
   * Which side of `from` the line leaves, and of `to` it reaches. Null leaves it
   * to the drawing. Like waypoints, only a person sets these, and they are not
   * part of the edge's identity: the same connection drawn another way round is
   * still the same connection.
   */
  fromSide: z.enum(EDGE_SIDES).nullable().default(null),
  toSide: z.enum(EDGE_SIDES).nullable().default(null),
});
export type PlanEdge = z.infer<typeof planEdgeSchema>;

/**
 * Everything but the two ends is optional here, and `normalizeEdge` fills the
 * rest in. Requiring each field to be spelled out meant that adding one to an
 * edge broke every literal in the codebase that had no opinion about it.
 */
export const planEdgeInputSchema = z.object({
  id: z.string().min(1).max(160).optional(),
  kind: z.enum(planEdgeKinds).default('depends_on'),
  from: slugSchema,
  to: slugSchema,
  label: z.string().max(120).nullish(),
  /** What sets this flow off: a click, a route change, a request, a timer. */
  via: z.string().max(200).nullish(),
  /** What travels along it: a payload, a record, an event, a return value. */
  carries: z.string().max(400).nullish(),
  /** Where the writing on the line goes. Layout output, like a node's position. */
  labelPosition: positionSchema.nullish(),
  /** Bends the line passes through. Only a person puts these here. */
  waypoints: z.array(positionSchema).max(WAYPOINT_MAX).nullish(),
  fromSide: z.enum(EDGE_SIDES).nullish(),
  toSide: z.enum(EDGE_SIDES).nullish(),
});
export type PlanEdgeInput = z.input<typeof planEdgeInputSchema>;

export function normalizeEdge(input: z.infer<typeof planEdgeInputSchema>): PlanEdge {
  return {
    id: input.id ?? edgeId(input.kind, input.from, input.to, input.via ?? null),
    kind: input.kind,
    from: input.from,
    to: input.to,
    label: input.label ?? null,
    via: input.via ?? null,
    carries: input.carries ?? null,
    labelPosition: input.labelPosition ?? null,
    waypoints: input.waypoints ?? [],
    fromSide: input.fromSide ?? null,
    toSide: input.toSide ?? null,
  };
}

/**
 * What is written on a line. A flow says what set it off and what it took
 * along; anything else carries a plain label. Read by the canvas, by layout
 * when it reserves room for it, and by the export.
 */
export function edgeNote(edge: Pick<PlanEdge, 'kind' | 'label' | 'via' | 'carries'>): string {
  if (edge.kind !== 'flows_to') return edge.label ?? '';
  return [edge.via, edge.carries].filter((part) => part !== null && part !== '').join(': ');
}

/**
 * A note left on the drawing rather than part of it.
 *
 * A node says what the system is; a comment says what somebody thinks about it —
 * a question, an objection, a reminder. Keeping the two apart is what lets the
 * export stay a description of the system: a note never becomes a file of its
 * own, and travels instead inside the note it is about.
 *
 * It is identified the way a node is, by a readable slug the author chooses, so
 * an agent leaving the same note twice leaves one note. `anchor` is the node it
 * is about, when it is about one; `position` is always where it is drawn.
 */
export const planCommentSchema = z.object({
  id: slugSchema,
  body: z.string().max(10_000).default(''),
  /** Who wrote it, as a display name. An agent writes under its owner's name. */
  author: z.string().max(120).default(''),
  /** ISO 8601. Set by whoever creates the comment. */
  at: z.string().max(40).default(''),
  position: positionSchema.nullable().default(null),
  /**
   * Bounds somebody dragged the note's corner to, or null for the size a note
   * is written at. Nothing computes this: a note is as big as its author
   * decided it needed to be, and layout never touches one.
   */
  size: sizeSchema.nullable().default(null),
  /** The node this is about, or null for a note on the canvas itself. */
  anchor: slugSchema.nullable().default(null),
  /**
   * Dealt with. A resolved comment stays in the document rather than being
   * deleted: what was asked and that it was settled is worth as much as the
   * answer, and the canvas puts it away rather than showing it.
   */
  resolved: z.boolean().default(false),
});
export type PlanComment = z.infer<typeof planCommentSchema>;

/** Every field but `id` is optional: an upsert merges into whatever is there. */
export const planCommentPatchSchema = z.object({
  id: slugSchema,
  body: z.string().max(10_000).optional(),
  author: z.string().max(120).optional(),
  at: z.string().max(40).optional(),
  position: positionSchema.nullable().optional(),
  size: sizeSchema.nullable().optional(),
  anchor: slugSchema.nullable().optional(),
  resolved: z.boolean().optional(),
});
export type PlanCommentPatch = z.infer<typeof planCommentPatchSchema>;

/**
 * What a plan is. A diagram is nodes and the lines between them; a document is
 * one long piece of Markdown. Absent means a diagram, which is every plan drawn
 * before documents existed.
 */
export const planTypes = ['diagram', 'document'] as const;
export type PlanType = (typeof planTypes)[number];

/** A document's text. Generous, but bounded, as everything stored is. */
export const DOCUMENT_MAX = 1_000_000;

const planBodySchema = z.object({
  version: z.literal(PLAN_DOC_VERSION).default(PLAN_DOC_VERSION),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).default(''),
  type: z.enum(planTypes).optional(),
  /** A document plan's Markdown. Only ever present on a document. */
  document: z.string().max(DOCUMENT_MAX).optional(),
  nodes: z.array(planNodeSchema).max(5000).default([]),
  edges: z.array(planEdgeSchema).max(20_000).default([]),
  comments: z.array(planCommentSchema).max(2000).default([]),
});

/** Referential integrity. Structural cycles are reported here; dependency cycles
 * are not, because export breaks those deterministically rather than rejecting. */
function checkIntegrity(
  doc: { nodes: PlanNode[]; edges: PlanEdge[]; comments: PlanComment[] },
  ctx: z.RefinementCtx,
): void {
  const slugs = new Set<string>();
  doc.nodes.forEach((node, index) => {
    if (slugs.has(node.slug)) {
      ctx.addIssue({
        code: 'custom',
        message: `duplicate node slug "${node.slug}"`,
        path: ['nodes', index, 'slug'],
      });
    }
    slugs.add(node.slug);
  });

  const parentOf = new Map<string, string>();
  doc.edges.forEach((edge, index) => {
    for (const [side, slug] of [
      ['from', edge.from],
      ['to', edge.to],
    ] as const) {
      if (!slugs.has(slug)) {
        ctx.addIssue({
          code: 'custom',
          message: `edge references unknown node "${slug}"`,
          path: ['edges', index, side],
        });
      }
    }

    if (edge.from === edge.to) {
      ctx.addIssue({
        code: 'custom',
        message: `edge connects "${edge.from}" to itself`,
        path: ['edges', index],
      });
      return;
    }

    if (edge.kind !== 'contains') return;

    const existing = parentOf.get(edge.to);
    if (existing !== undefined && existing !== edge.from) {
      ctx.addIssue({
        code: 'custom',
        message: `"${edge.to}" is already contained by "${existing}"`,
        path: ['edges', index],
      });
      return;
    }
    parentOf.set(edge.to, edge.from);
  });

  const ids = new Set<string>();
  doc.comments.forEach((comment, index) => {
    if (ids.has(comment.id)) {
      ctx.addIssue({
        code: 'custom',
        message: `duplicate comment id "${comment.id}"`,
        path: ['comments', index, 'id'],
      });
    }
    ids.add(comment.id);
    if (comment.anchor !== null && !slugs.has(comment.anchor)) {
      ctx.addIssue({
        code: 'custom',
        message: `comment "${comment.id}" is anchored to unknown node "${comment.anchor}"`,
        path: ['comments', index, 'anchor'],
      });
    }
  });

  for (const start of parentOf.keys()) {
    const seen = new Set<string>([start]);
    let cursor = parentOf.get(start);
    while (cursor !== undefined) {
      if (seen.has(cursor)) {
        ctx.addIssue({
          code: 'custom',
          message: `containment cycle through "${cursor}"`,
          path: ['edges'],
        });
        break;
      }
      seen.add(cursor);
      cursor = parentOf.get(cursor);
    }
  }
}

export const planDocSchema = planBodySchema
  .extend({
    id: z.string().min(1).max(64),
    updatedAt: z.string().min(1),
  })
  .superRefine(checkIntegrity);
export type PlanDoc = z.infer<typeof planDocSchema>;

/** What an agent submits to `create_plan`: structure without server-owned fields. */
export const planSpecSchema = planBodySchema
  .omit({ edges: true, comments: true })
  .extend({ edges: z.array(planEdgeInputSchema).max(20_000).default([]) });
export type PlanSpec = z.infer<typeof planSpecSchema>;
export type PlanSpecInput = z.input<typeof planSpecSchema>;

/** Whether a plan is a document rather than a diagram. */
export function isDocumentPlan(doc: Pick<PlanDoc, 'type'>): boolean {
  return doc.type === 'document';
}

export function emptyPlanDoc(id: string, title: string): PlanDoc {
  return {
    version: PLAN_DOC_VERSION,
    id,
    title,
    description: '',
    nodes: [],
    edges: [],
    comments: [],
    updatedAt: new Date(0).toISOString(),
  };
}
