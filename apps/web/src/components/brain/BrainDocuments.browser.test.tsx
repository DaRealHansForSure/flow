import { type BrainDocument, EnvironmentId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render } from "../../../test/render";
import { BrainDocumentDialog } from "./BrainDocuments";

const state = { execute: vi.fn() };

vi.mock("../../state/use-atom-command", () => ({
  useAtomCommand: () => state.execute,
}));
// The real renderer loads the syntax highlighter, which this dialog's buttons do not need.
vi.mock("../ChatMarkdown", () => ({
  default: ({ text }: { text: string }) => <p>{text}</p>,
}));

const environmentId = EnvironmentId.make("local");

function setup() {
  state.execute = vi.fn(async () => ({ _tag: "Success", value: { error: null } }));
}

function releaseDoc(status: BrainDocument["status"]): BrainDocument {
  return {
    id: "doc-1",
    kind: "doc",
    name: "Release steps",
    description: "How a release is published.",
    text: "Push the release branch.",
    revision: 3,
    sessionId: "chat",
    repo: null,
    lifecycle: "standing",
    status,
    halfLifeDays: null,
    createdAt: 1_000,
    updatedAt: 2_000,
  };
}

it.each([
  { status: "active", button: "Retire", operation: "retire" },
  { status: "superseded", button: "Restore", operation: "restore" },
] as const)(
  "a $status document offers $button and closes once the Brain accepted it",
  async ({ status, button, operation }) => {
    setup();
    const onClose = vi.fn();
    const document = releaseDoc(status);
    await using screen = await render(
      <BrainDocumentDialog
        document={document}
        initial={document}
        environmentId={environmentId}
        workspaceId="brain"
        onClose={onClose}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: button }));
    expect(state.execute).toHaveBeenCalledExactlyOnceWith({
      environmentId,
      input: { action: "updateDocument", workspaceId: "brain", documentId: "doc-1", operation },
    });
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  },
);

it("keeps the document open and says why when the Brain refuses", async () => {
  setup();
  state.execute = vi.fn(async () => ({
    _tag: "Success",
    value: { error: "Retire and restore documents on the computer that hosts this Brain." },
  }));
  const onClose = vi.fn();
  const document = releaseDoc("active");
  await using screen = await render(
    <BrainDocumentDialog
      document={document}
      initial={document}
      environmentId={environmentId}
      workspaceId="brain"
      onClose={onClose}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Retire" }));
  await expect
    .element(
      screen.getByText("Retire and restore documents on the computer that hosts this Brain."),
    )
    .toBeVisible();
  expect(onClose).not.toHaveBeenCalled();
});
