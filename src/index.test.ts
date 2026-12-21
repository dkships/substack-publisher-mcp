import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const SERVER = fileURLToPath(new URL("./index.ts", import.meta.url));

// Every call below must fail validation. If one slips through, it stops here
// instead of reaching Substack.
const BLOCK_NETWORK =
  'data:text/javascript,globalThis.fetch=async()=>{throw new Error("blocked")}';

// Runs the real server over stdio.
const connect = async (env: Record<string, string>) => {
  const client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["--import", "tsx", "--import", BLOCK_NETWORK, SERVER],
      env,
      stderr: "ignore",
    })
  );
  return client;
};

const toolNames = async (client: Client) =>
  (await client.listTools()).tools.map((tool) => tool.name);

describe("server", () => {
  let client: Client;

  before(async () => {
    client = await connect({
      SUBSTACK_API_KEY: "test-key",
      SUBSTACK_ENABLE_WRITE_TOOLS: "true",
    });
  });
  after(() => client.close());

  const rejectsUnknown = async (
    name: string,
    args: Record<string, unknown>,
    key: string
  ) => {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, true);
    assert.match(JSON.stringify(result.content), new RegExp(key));
    assert.match(JSON.stringify(result.content), /Unrecognized key/);
  };

  test("rejects misspelled arguments instead of using defaults", async () => {
    await rejectsUnknown(
      "import_subscribers",
      { emailAddresses: ["a@example.com"], sendWelcomeEmail: false },
      "sendWelcomeEmail"
    );
    await rejectsUnknown(
      "comp_subscription",
      { email: "a@example.com", days: 7 },
      "days"
    );
    await rejectsUnknown("list_posts", { start_date: "2026-01-01" }, "start_date");
  });

  test("hides write tools unless they are enabled", async () => {
    assert.ok((await toolNames(client)).includes("comp_subscription"));

    const readOnly = await connect({ SUBSTACK_API_KEY: "test-key" });
    const names = await toolNames(readOnly);
    await readOnly.close();

    assert.equal(names.length, 7);
    assert.ok(!names.includes("import_subscribers"));
    assert.ok(!names.includes("comp_subscription"));
  });
});
