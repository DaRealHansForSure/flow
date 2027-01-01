// Shared tool surface for external coding agents, regardless of transport.
// These names are a contract with installed apps, Cloud Brains and users' permission
// files (FLOW_READ_TOOLS in bin/lib/materialize.mjs): never rename one; add instead.
export const SESSION_VERBS = new Set([
  "orient", "find_entity", "get_entity", "read_query", "list_schema",
  "correct_graph", "remember", "search_knowledge", "update_knowledge",
  "source_read", "source_search",
]);

// The verbs that change the Brain. Every other session verb only reads, so harnesses may
// pre-approve it (FLOW_READ_TOOLS); these keep the harness's own permission prompt.
export const SESSION_WRITE_VERBS = new Set(["remember", "correct_graph", "update_knowledge"]);
