// A coding agent's own changes to curated knowledge: edit an Auto-Doc or Auto-Skill,
// retire one that is wrong or outdated, or bring a retired one back. Every change is
// recorded in the calling conversation first, so the document cites who changed it and
// why, and the curator reads the change instead of silently undoing it.
import type { FastifyInstance } from "fastify";
import type { CurationStore } from "./store.js";
import type {
  BrainDocument,
  BrainDocumentSummary,
  CurationCheckpoint,
  DocumentStatus,
  SaveDocument,
} from "./types.js";

export const KNOWLEDGE_ACTIONS = ["edit", "retire", "restore", "list_retired"] as const;
export type KnowledgeAction = (typeof KNOWLEDGE_ACTIONS)[number];

/** The captured-event marker the transcript renders for the curator. */
export const KNOWLEDGE_UPDATE_EVENT = "knowledge_update";

const MAX_REASON_CHARACTERS = 600;
const EDITABLE_TEXT_FIELDS = ["name", "description", "text", "replaceFrom", "replaceTo"] as const;

export interface KnowledgeUpdate {
  action: KnowledgeAction;
  id?: string;
  reason?: string;
  expectedRevision?: number;
  name?: string;
  description?: string;
  text?: string;
  replaceFrom?: string;
  replaceTo?: string;
}

/** What the host stores in the conversation before the document changes. */
export interface KnowledgeUpdateRecord {
  sessionUpdate: typeof KNOWLEDGE_UPDATE_EVENT;
  action: Exclude<KnowledgeAction, "list_retired">;
  id: string;
  name: string;
  reason: string;
}

/** Stores the record as conversation evidence and returns the checkpoint that covers it. */
export type RecordKnowledgeUpdate = (record: KnowledgeUpdateRecord) => CurationCheckpoint;

export class KnowledgeUpdateError extends Error {}

/** Retired Auto-Docs and Auto-Skills, newest first, so a retirement can be found and undone. */
export function retiredKnowledgeDocuments(store: CurationStore): BrainDocumentSummary[] {
  return store
    .list({ includeInactive: true })
    .filter((document) => document.status === "superseded" && isEditableKind(document));
}

/** The retired documents as an agent needs them: enough to pick one and restore it. */
export function listRetiredKnowledge(store: CurationStore) {
  return retiredKnowledgeDocuments(store)
    .map((document) => ({
      id: document.id,
      kind: document.kind,
      name: document.name,
      description: document.description,
      revision: document.revision,
      retiredAt: document.updatedAt,
    }));
}

/**
 * Applies one edit, retirement or restoration. Throws for a request the caller can correct;
 * a refused request leaves nothing behind, neither in the document nor in the conversation.
 */
export function updateKnowledge(
  store: CurationStore,
  input: KnowledgeUpdate,
  recordUpdate: RecordKnowledgeUpdate,
): BrainDocument {
  if (input.action === "list_retired") {
    throw new KnowledgeUpdateError("list_retired reads; it does not change a document.");
  }
  const reason = (input.reason ?? "").trim();
  if (!reason) {
    throw new KnowledgeUpdateError("Give a reason: it is kept with the document as its provenance.");
  }
  if (reason.length > MAX_REASON_CHARACTERS) {
    throw new KnowledgeUpdateError(`Keep the reason below ${MAX_REASON_CHARACTERS} characters.`);
  }
  if (!input.id) {
    throw new KnowledgeUpdateError("Pass the document id from search_knowledge or orient.");
  }
  const previous = store.get(input.id);
  if (!previous) {
    throw new KnowledgeUpdateError("Document not found. This tool changes existing documents only.");
  }
  if (!isEditableKind(previous)) {
    throw new KnowledgeUpdateError(refusalForKind(previous.kind));
  }
  if (input.expectedRevision !== undefined && input.expectedRevision !== previous.revision) {
    throw new KnowledgeUpdateError(
      `Document changed. Read revision ${previous.revision} with get_entity and retry.`,
    );
  }

  const change = changeFor(store, input, previous);
  const action = input.action;
  // The store can still refuse the save (unchanged text, a passage that does not match once).
  // The conversation row must not outlive such a refusal: the curator would read a change
  // that never happened.
  return store.atomically(() => {
    const checkpoint = recordUpdate({
      sessionUpdate: KNOWLEDGE_UPDATE_EVENT,
      action,
      id: previous.id,
      name: previous.name,
      reason,
    });
    return store.save(checkpoint, {
      ...change,
      id: previous.id,
      kind: previous.kind,
      expectedRevision: previous.revision,
      evidence: [checkpoint.through],
    });
  });
}

/** POST /v1/knowledge/update, the endpoint behind the gateway's update_knowledge verb. */
export function registerKnowledgeRoutes(
  app: FastifyInstance,
  store: CurationStore,
  recordFor: (session: string | null, repo: string | null) => RecordKnowledgeUpdate,
  onChanged: () => void,
): void {
  app.post<{ Body: KnowledgeUpdate & { session?: string | null; repo?: string | null } }>(
    "/v1/knowledge/update",
    async (request, reply) => {
      const body = request.body ?? ({} as KnowledgeUpdate);
      if (!KNOWLEDGE_ACTIONS.includes(body.action)) {
        return reply.code(400).send({ error: `action must be one of ${KNOWLEDGE_ACTIONS.join(", ")}.` });
      }
      if (body.action === "list_retired") {
        return reply.send({ status: "ok", retired: listRetiredKnowledge(store) });
      }
      try {
        const session = body.session ? String(body.session) : null;
        const repo = body.repo ? String(body.repo) : null;
        const document = updateKnowledge(store, body, recordFor(session, repo));
        onChanged();
        return reply.send({
          status: "saved",
          id: document.id,
          kind: document.kind,
          name: document.name,
          revision: document.revision,
          documentStatus: document.status,
        });
      } catch (error) {
        // The store rejects unchanged text, oversized documents and stale revisions with
        // messages written for the caller, exactly like this module's own refusals.
        return reply.code(400).send({ error: error instanceof Error ? error.message : String(error) });
      }
    },
  );
}

function isEditableKind(document: { kind: BrainDocument["kind"] }): boolean {
  return document.kind === "doc" || document.kind === "skill";
}

function refusalForKind(kind: BrainDocument["kind"]): string {
  if (kind === "notes") {
    return "Conversation notes are rewritten by the curator from the transcript. Use remember to correct them.";
  }
  return "Only Auto-Docs and Auto-Skills can be changed with this tool.";
}

/** The fields one action may change; everything else keeps its stored value. */
function changeFor(
  store: CurationStore,
  input: KnowledgeUpdate,
  previous: BrainDocument,
): Partial<SaveDocument> {
  if (input.action === "edit") {
    return editedFields(input);
  }
  const isRetired = previous.status === "superseded";
  if (input.action === "retire") {
    if (isRetired) {
      throw new KnowledgeUpdateError("This document is already retired.");
    }
    return { status: "superseded" };
  }
  if (!isRetired) {
    throw new KnowledgeUpdateError("This document is not retired.");
  }
  return { status: statusBeforeRetirement(store, previous) };
}

/** A restored document is active or resolved again, whichever it was when it was retired. */
function statusBeforeRetirement(store: CurationStore, retired: BrainDocument): DocumentStatus {
  for (let revision = retired.revision - 1; revision > 0; revision--) {
    const earlier = store.revision(retired.id, revision);
    if (earlier && earlier.status !== "superseded") {
      return earlier.status;
    }
  }
  return "active";
}

function editedFields(input: KnowledgeUpdate): Partial<SaveDocument> {
  if (input.expectedRevision === undefined) {
    throw new KnowledgeUpdateError("An edit needs expectedRevision: read the document with get_entity first.");
  }
  const change: Partial<SaveDocument> = {};
  for (const field of EDITABLE_TEXT_FIELDS) {
    const value = input[field];
    if (typeof value === "string") {
      change[field] = value;
    }
  }
  if (Object.keys(change).length === 0) {
    throw new KnowledgeUpdateError("Pass what to change: text, replaceFrom/replaceTo, name or description.");
  }
  if (change.text !== undefined && change.replaceFrom !== undefined) {
    throw new KnowledgeUpdateError("Pass either the full text or replaceFrom/replaceTo, not both.");
  }
  return change;
}
