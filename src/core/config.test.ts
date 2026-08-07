import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "fs/promises";
import * as log from "./log.js";
import { loadUserConfig } from "./config.js";

describe("loadUserConfig", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns the parsed config on success", async () => {
    vi.spyOn(fs, "readFile").mockResolvedValue(JSON.stringify({ packageManager: "pnpm", fullName: "Jane" }));
    const config = await loadUserConfig();
    expect(config).toEqual({ packageManager: "pnpm", fullName: "Jane" });
  });

  it("silently returns {} when the file doesn't exist (ENOENT)", async () => {
    const err = Object.assign(new Error("not found"), { code: "ENOENT" });
    vi.spyOn(fs, "readFile").mockRejectedValue(err);
    const warnSpy = vi.spyOn(log, "warn").mockImplementation(() => {});

    const config = await loadUserConfig();

    expect(config).toEqual({});
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("warns visibly (not just via --debug) on malformed JSON, and returns {}", async () => {
    vi.spyOn(fs, "readFile").mockResolvedValue("{not valid json");
    const warnSpy = vi.spyOn(log, "warn").mockImplementation(() => {});

    const config = await loadUserConfig();

    expect(config).toEqual({});
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining(".projexrc"));
  });
});
