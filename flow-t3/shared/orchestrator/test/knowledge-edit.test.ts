import * as NodeTest from "node:test";
import * as NodeAssert from "node:assert/strict";
import Database from "better-sqlite3";
import { CurationStore } from "../src/curation/store.js";
import { CurationPublicTools } from "../src/curation/public-tools.js";
import {
  KnowledgeUpdateError,
  listRetiredKnowledge,
  updateKnowledge,
  type KnowledgeUpdateRecord,
} from "../src/curation/knowledge-edit.js";

const CHAT = "chat";

function brain() {
  const db = new Database(":memory:");
  db.exec(
    "CREATE TABLE t3_capture(seq INTEGER PRIMARY KEY AUTOINCREMENT, session TEXT, data TEXT, ts INTEGER); INSERT INTO t3_capture(session, ts) VALUES ('chat', 1000)",
  );
  const store = new CurationStore(db);
  const records: KnowledgeUpdateRecord[] = [];
  // Stands in for the Brain host: the change becomes a conversation row before it is saved.
  const recordUpdate = (record: KnowledgeUpdateRecord) => {
    records.push(record);
    const inserted = db
      .prepare("INSERT INTO t3_capture(session, data, ts) VALUES (?, ?, ?)")
      .run(CHAT, JSON.stringify(record), 2000);
    const sequence = Number(inserted.lastInsertRowid);
    return { sessionId: CHAT, repo: "flow", after: sequence - 1, through: sequence };
  };
  const doc = store.save(
    { sessionId: CHAT, repo: "flow", after: 0, through: 1 },
    {
      kind: "doc",
      name: "Release steps",
      description: "How a release is published.",
      text: "Push the release branch, then wait for the tag.",
      evidence: [1],
    },
  );
  return { store, records, recordUpdate, doc };
}

NodeTest.test("an agent retires a document, finds it again and restores it", () => {
  const { store, records, recordUpdate, doc } = brain();
  const tools = new CurationPublicTools(store);
  const search = () =>
    JSON.stringify(tools.augment("search_knowledge", { query: "release steps" }, { content: [] }));

  const retired = updateKnowledge(
    store,
    { action: "retire", id: doc.id, reason: "Replaced by the one-pass release." },
    recordUpdate,
  );
  NodeAssert.equal(retired.status, "superseded");
  NodeAssert.doesNotMatch(search(), new RegExp(doc.id));
  NodeAssert.deepEqual(
    listRetiredKnowledge(store).map((entry) => entry.id),
    [doc.id],
  );
  NodeAssert.equal(records[0]!.reason, "Replaced by the one-pass release.");
  // The conversation row is cited, so the document shows who changed it.
  NodeAssert.equal(store.evidence(doc.id).length, 2);

  const restored = updateKnowledge(
    store,
    { action: "restore", id: doc.id, reason: "Still the documented path." },
    recordUpdate,
  );
  NodeAssert.equal(restored.status, "active");
  NodeAssert.match(search(), new RegExp(doc.id));
  NodeAssert.deepEqual(listRetiredKnowledge(store), []);
});

NodeTest.test("an edit replaces one passage and refuses a stale revision", () => {
  const { store, recordUpdate, doc } = brain();
  const edited = updateKnowledge(
    store,
    {
      action: "edit",
      id: doc.id,
      reason: "The tag is pushed by hand.",
      expectedRevision: doc.revision,
      replaceFrom: "wait for the tag",
      replaceTo: "push the tag",
    },
    recordUpdate,
  );
  NodeAssert.equal(edited.text, "Push the release branch, then push the tag.");
  NodeAssert.equal(edited.revision, doc.revision + 1);
  NodeAssert.equal(store.revision(doc.id, doc.revision)!.text, doc.text);

  NodeAssert.throws(
    () =>
      updateKnowledge(
        store,
        { action: "edit", id: doc.id, reason: "Late.", expectedRevision: doc.revision, text: "x" },
        recordUpdate,
      ),
    /Document changed/,
  );
});

NodeTest.test("a refused request leaves no row in the conversation", () => {
  const { store, records, recordUpdate, doc } = brain();
  const notes = store.save(
    { sessionId: CHAT, repo: "flow", after: 0, through: 1 },
    { kind: "notes", text: "The owner asked for a release.", evidence: [1] },
  );
  const refused: Array<Parameters<typeof updateKnowledge>[1]> = [
    { action: "retire", id: doc.id },
    { action: "retire", id: "missing", reason: "Gone." },
    { action: "retire", id: notes.id, reason: "Wrong." },
    { action: "restore", id: doc.id, reason: "Never retired." },
    { action: "edit", id: doc.id, reason: "No revision.", text: "New text." },
    { action: "edit", id: doc.id, reason: "Nothing to change.", expectedRevision: doc.revision },
  ];
  for (const request of refused) {
    NodeAssert.throws(() => updateKnowledge(store, request, recordUpdate), KnowledgeUpdateError);
  }
  NodeAssert.deepEqual(records, []);
});
