import { tableRows, type Row } from '@schematic/charts';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Code2, Eye } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { useT } from '@/i18n';
import { cn } from '@/lib/utils';

import { ChartView, type TableLookup } from '../../visuals/ChartView';
import { MathView } from '../../visuals/MathView';
import { MermaidView } from '../../visuals/MermaidView';
import { embeddedPlanId, PlanEmbed } from '../../visuals/PlanEmbed';

/** The fence languages drawn rather than shown as code. */
const DRAWN = new Set(['chart', 'mermaid']);

/**
 * A code block. A ```chart or ```mermaid fence is drawn, with its source a
 * click away for whoever may edit it; any other language stays code.
 */
export function CodeBlockView({ node, editor }: NodeViewProps) {
  const t = useT();
  const language = String(node.attrs['language'] ?? '').toLowerCase();
  const [editing, setEditing] = useState(false);
  const editable = editor.isEditable;

  if (!DRAWN.has(language)) {
    return (
      <NodeViewWrapper as="pre">
        <NodeViewContent<'code'>
          as="code"
          className={language ? `language-${language}` : undefined}
        />
      </NodeViewWrapper>
    );
  }

  const source = node.textContent;
  return (
    <NodeViewWrapper className="visual-block group relative" data-language={language}>
      {editable ? (
        <button
          type="button"
          contentEditable={false}
          className={cn(
            'visual-block-toggle absolute top-1 right-1 z-10 flex items-center gap-1 rounded-md border border-rule bg-surface-2 px-2 py-1 text-xs text-ink-muted transition-opacity hover:text-ink focus-visible:opacity-100',
            // Out of the drawing's way until the pointer is over it.
            !editing && 'opacity-0 group-hover:opacity-100',
          )}
          onClick={() => setEditing((was) => !was)}
        >
          {editing ? <Eye className="size-3.5" /> : <Code2 className="size-3.5" />}
          {editing ? t.editor.visuals.done : t.editor.visuals.editSource}
        </button>
      ) : null}
      {language === 'chart' ? (
        <ChartWithTables source={source} editor={editor} />
      ) : (
        <MermaidView source={source} />
      )}
      <pre className={cn(!editing && 'hidden')}>
        <NodeViewContent<'code'> as="code" className={`language-${language}`} />
      </pre>
    </NodeViewWrapper>
  );
}

function ChartWithTables({ source, editor }: { source: string; editor: Editor }) {
  const tables = useDocumentTables(editor);
  return <ChartView source={source} tables={tables} />;
}

/**
 * The document's tables as chart rows, kept current as they are edited. The
 * lookup only changes when a table's text does, so typing elsewhere does not
 * lay every chart out again.
 */
function useDocumentTables(editor: Editor): TableLookup {
  const [signature, setSignature] = useState(() => tablesSignature(editor.state.doc));
  useEffect(() => {
    const update = (): void => setSignature(tablesSignature(editor.state.doc));
    editor.on('update', update);
    return () => {
      editor.off('update', update);
    };
  }, [editor]);
  return useMemo(() => {
    const tables = JSON.parse(signature) as string[][][];
    const cache = new Map<number, Row[]>();
    return (index: number) => {
      const table = tables[index - 1];
      if (table === undefined) return null;
      let rows = cache.get(index);
      if (rows === undefined) {
        const [header = [], ...body] = table;
        rows = tableRows(header, body);
        cache.set(index, rows);
      }
      return rows;
    };
  }, [signature]);
}

function tablesSignature(doc: PMNode): string {
  const tables: string[][][] = [];
  doc.descendants((node) => {
    if (node.type.name !== 'table') return true;
    const rows: string[][] = [];
    node.forEach((row) => {
      const cells: string[] = [];
      row.forEach((cell) => cells.push(cell.textContent));
      rows.push(cells);
    });
    tables.push(rows);
    return false;
  });
  return JSON.stringify(tables);
}

/** Inline math: the formula typeset, and a field to change it when it is clicked. */
export function MathInlineView(props: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" className={cn('math-node', props.selected && 'is-selected')}>
      <MathEditing {...props} display={false} />
    </NodeViewWrapper>
  );
}

/** A math block: the formula typeset on its own line. */
export function MathBlockView(props: NodeViewProps) {
  return (
    <NodeViewWrapper className={cn('math-node my-3', props.selected && 'is-selected')}>
      <MathEditing {...props} display />
    </NodeViewWrapper>
  );
}

function MathEditing({
  node,
  editor,
  updateAttributes,
  deleteNode,
  display,
}: NodeViewProps & { display: boolean }) {
  const t = useT();
  const latex = String(node.attrs['latex'] ?? '');
  // A formula just inserted from the menu opens ready to write.
  const [draft, setDraft] = useState<string | null>(latex === '' && editor.isEditable ? '' : null);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => {
    if (draft !== null) field.current?.focus();
  }, [draft !== null]);

  const commit = (): void => {
    if (draft === null) return;
    const next = draft.trim();
    setDraft(null);
    if (next === '') deleteNode();
    else if (next !== latex) updateAttributes({ latex: next });
  };
  const keys = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setDraft(null);
      if (latex === '') deleteNode();
    } else if (event.key === 'Enter' && (!display || event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      commit();
    }
  };

  if (draft !== null) {
    const shared = {
      ref: field,
      value: draft,
      placeholder: t.editor.visuals.mathPlaceholder,
      onChange: (event: { target: { value: string } }) => setDraft(event.target.value),
      onBlur: commit,
      onKeyDown: keys,
      className:
        'w-full rounded-md border border-rule-strong bg-surface-2 px-2 py-1 font-mono text-sm text-ink outline-none',
    };
    return (
      <span
        contentEditable={false}
        className={display ? 'block' : 'inline-block min-w-48 align-middle'}
      >
        {display ? (
          <textarea rows={Math.max(2, draft.split('\n').length)} {...shared} />
        ) : (
          <input {...shared} />
        )}
        {display ? <MathView latex={draft || ' '} display className="mt-2" /> : null}
      </span>
    );
  }
  return (
    <span
      contentEditable={false}
      className={cn(display && 'block', editor.isEditable && 'cursor-text')}
      onDoubleClick={() => editor.isEditable && setDraft(latex)}
      title={editor.isEditable ? t.editor.visuals.mathEdit : undefined}
    >
      <MathView latex={latex} display={display} />
    </span>
  );
}

/** A picture, or — when it points at a plan — that plan, embedded. */
export function ImageView({ node }: NodeViewProps) {
  const src = String(node.attrs['src'] ?? '');
  const alt = String(node.attrs['alt'] ?? '');
  const title = node.attrs['title'] as string | null;
  const planId = embeddedPlanId(src);
  return (
    <NodeViewWrapper data-drag-handle="">
      {planId !== null ? (
        <PlanEmbed planId={planId} title={alt || title || planId} />
      ) : (
        <img src={src} alt={alt} title={title ?? undefined} loading="lazy" />
      )}
    </NodeViewWrapper>
  );
}
