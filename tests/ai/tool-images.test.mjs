import { describe, expect, it } from "./vitest-shim.mjs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createToolMcpServer } from "../../src/ai/runtime/mcp/toolServer.js";
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
describe("app tools", () => {
    it("return pictures for the model as MCP image content, after the text", async () => {
        const server = createToolMcpServer([{ name: "read_image", description: "Shows an image.", inputSchema: { type: "object" } }], async () => ({ content: '{"id":"a1"}', images: [{ mimeType: "image/png", data: png }] }));
        const [a, b] = InMemoryTransport.createLinkedPair();
        const client = new Client({ name: "test", version: "1" });
        await Promise.all([server.connect(a), client.connect(b)]);
        try {
            const result = await client.callTool({ name: "read_image", arguments: {} });
            expect(result.content).toEqual([{ type: "text", text: '{"id":"a1"}' }, { type: "image", data: png, mimeType: "image/png" }]);
            expect(result.isError).toBe(false);
        }
        finally {
            await client.close();
            await server.close();
        }
    });
});
