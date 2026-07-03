import { describe, it, expect } from "vitest";
import worker from "../src/index";

describe("SecureTheCloud lab runtime API", () => {
  it("returns health status", async () => {
    const response = await worker.fetch(new Request("https://example.com/api/health"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.service).toBe("securethecloud-lab-runtime-api");
  });

  it("returns MCP tools", async () => {
    const response = await worker.fetch(new Request("https://example.com/api/mcp/tools"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
  });
});
