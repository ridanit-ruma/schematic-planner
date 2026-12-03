import { markdownToDoc } from '@schematic/body';
import { Extension, type JSONContent } from '@tiptap/core';
import { Slice, type Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion';

import type { Editor, Range } from '@tiptap/core';
import type { LucideIcon } from 'lucide-react';

/** One line of a menu opened by typing: a block to turn into, a node to link to. */
export interface MenuItem {
  readonly key: string;
  readonly icon: LucideIcon;
  readonly label: string;
  /** Said after the label, quieter: where a linked node lives. */
  readonly hint?: string;
  /** Carries the choice out, after removing what was typed to open the menu. */
  readonly run: (editor: Editor, range: Range) => void;
}

export interface SlashMenuBridge {
  /** Called with the open menu's state, or null once it closes. */
  readonly onChange: (props: SuggestionProps<MenuItem, MenuItem> | null) => void;
  /** The open menu's keyboard handling; true when it used the key. */
  readonly onKeyDown: (event: KeyboardEvent) => boolean;
  readonly items: (query: string) => MenuItem[] | Promise<MenuItem[]>;
}

/**
 * `/` opens a menu of blocks. The menu itself is React, drawn by the editor
 * component; this only reports what was typed and where.
 */
export const SlashCommand = Extension.create<{
  bridge: SlashMenuBridge | null;
  char: string;
  allowSpaces: boolean;
}>({
  name: 'slashCommand',

  addOptions() {
    return { bridge: null, char: '/', allowSpaces: false };
  },

  addProseMirrorPlugins() {
    const bridge = this.options.bridge;
    if (bridge === null) return [];
    return [
      Suggestion<MenuItem, MenuItem>({
        editor: this.editor,
        pluginKey: new PluginKey(this.name),
        char: this.options.char,
        allowSpaces: this.options.allowSpaces,
        // Not in code: a path typed there is a path.
        allow: ({ state, range }) => !state.doc.resolve(range.from).parent.type.spec.code,
        items: ({ query }) => bridge.items(query),
        command: ({ editor, range, props }) => props.run(editor, range),
        render: () => ({
          onStart: (props) => bridge.onChange(props),
          onUpdate: (props) => bridge.onChange(props),
          onExit: () => bridge.onChange(null),
          onKeyDown: ({ event }: SuggestionKeyDownProps) => bridge.onKeyDown(event),
        }),
      }),
    ];
  },
});

/** Block syntax at the start of a line, or inline syntax anywhere. */
const MARKDOWN =
  /(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s?|```|~~~|\|.+\||<details)|\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\[[^\]]+\]\([^)]+\)/;

/**
 * Pasted Markdown arrives as blocks, the way the same text written by an agent
 * would. Plain text with no Markdown in it, and anything that came with HTML,
 * is left to the editor's own paste.
 */
export const MarkdownPaste = Extension.create({
  name: 'markdownPaste',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('markdownPaste'),
        props: {
          handlePaste: (view, event) => {
            const data = event.clipboardData;
            if (data === null || data.types.includes('text/html')) return false;
            const text = data.getData('text/plain');
            if (text === '' || !MARKDOWN.test(text)) return false;
            if (view.state.selection.$from.parent.type.spec.code === true) return false;
            const doc = markdownToDoc(text, view.state.schema);
            view.dispatch(
              view.state.tr.replaceSelection(Slice.maxOpen(doc.content)).scrollIntoView(),
            );
            return true;
          },
        },
      }),
    ];
  },
});

/**
 * Files dropped or pasted into a body land where they were dropped: a picture
 * as a picture block, anything else as a link to it.
 *
 * The position is taken when the file is let go of and used once the upload
 * comes back, so a slow upload lands where it was aimed, not where the caret
 * has since wandered.
 *
 * shortcut: the position is not mapped through edits made during the upload; a
 * collaborator typing above it can shift it by those characters. Map it through
 * the transactions in between if that ever shows.
 */
export interface FileDropOptions {
  upload: ((file: File) => Promise<JSONContent>) | null;
  onError: (cause: unknown) => void;
}

/**
 * The edge of the block a point is in: before it at the block's very start,
 * after it anywhere else. A file is a block of its own, and put down inside a
 * sentence it would cut the sentence — and any link in it — in two.
 */
export function blockEdge(doc: PMNode, at: number): number {
  const $at = doc.resolve(Math.max(0, Math.min(at, doc.content.size)));
  if ($at.depth === 0) return $at.pos;
  // The outermost block below the document that is not a list or a quote's
  // own item: the textblock the point sits in.
  const depth = $at.parent.isTextblock ? $at.depth : $at.depth + 1;
  if (depth > $at.depth) return $at.pos;
  return $at.parentOffset === 0 ? $at.before(depth) : $at.after(depth);
}

export const FileDrop = Extension.create<FileDropOptions>({
  name: 'fileDrop',

  addOptions() {
    return { upload: null, onError: () => undefined };
  },

  addProseMirrorPlugins() {
    const { upload, onError } = this.options;
    const editor = this.editor;
    if (upload === null) return [];

    const put = (files: readonly File[], at: number): void => {
      void (async () => {
        try {
          const content: JSONContent[] = [];
          // One after another, so the files land in the order they were chosen
          // and a refusal stops the rest rather than leaving a gap among them.
          for (const file of files) content.push(await upload(file));
          editor.chain().insertContentAt(blockEdge(editor.state.doc, at), content).run();
        } catch (cause) {
          onError(cause);
        }
      })();
    };

    return [
      new Plugin({
        key: new PluginKey('fileDrop'),
        props: {
          handleDrop: (view, event, _slice, moved) => {
            const files = [...(event.dataTransfer?.files ?? [])];
            if (moved || files.length === 0 || !view.editable) return false;
            event.preventDefault();
            const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
            put(files, at?.pos ?? view.state.selection.from);
            return true;
          },
          handlePaste: (view, event) => {
            const files = [...(event.clipboardData?.files ?? [])];
            if (files.length === 0 || !view.editable) return false;
            event.preventDefault();
            put(files, view.state.selection.from);
            return true;
          },
        },
      }),
    ];
  },
});

/**
 * Ctrl- or ⌘-click opens a link. A plain click places the caret, as it must in
 * something being written, so links in an editable body were not followable.
 */
export const LinkOpen = Extension.create<{ open: ((href: string) => void) | null }>({
  name: 'linkOpen',

  addOptions() {
    return { open: null };
  },

  addProseMirrorPlugins() {
    const open = this.options.open;
    if (open === null) return [];
    return [
      new Plugin({
        key: new PluginKey('linkOpen'),
        props: {
          handleClick: (_view, _pos, event) => {
            if (!(event.metaKey || event.ctrlKey)) return false;
            const href = (event.target as Element | null)?.closest('a')?.getAttribute('href');
            if (href == null || href === '') return false;
            event.preventDefault();
            open(href);
            return true;
          },
        },
      }),
    ];
  },
});
