import type * as Y from 'yjs';

export const META_KEY = 'meta';
export const NODES_KEY = 'nodes';
export const EDGES_KEY = 'edges';
export const COMMENTS_KEY = 'comments';
/** A document plan's text, as the blocks the editor is bound to. */
export const DOCUMENT_KEY = 'document';

export type YNode = Y.Map<unknown>;
export type YEdge = Y.Map<unknown>;
export type YComment = Y.Map<unknown>;

/**
 * Transaction origins. Yjs hands the origin to every observer, which is how a
 * client tells its own writes apart from ones arriving over the socket.
 */
export const ORIGIN_LOCAL = 'local';
export const ORIGIN_REMOTE = 'remote';
export const ORIGIN_AGENT = 'agent';
export const ORIGIN_LAYOUT = 'layout';
/** The server converting bodies stored as text into block-editor fragments. */
export const ORIGIN_MIGRATE = 'migrate';
