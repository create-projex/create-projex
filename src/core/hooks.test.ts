import { describe, it, expect } from "vitest";
import { isSafeArgv, tokenize, splitChain } from "./hooks.js";

describe("tokenize", () => {
  it("splits on whitespace", () => {
    expect(tokenize("git add .")).toEqual(["git", "add", "."]);
  });

  it("keeps quoted sections as a single token, stripping the quotes", () => {
    expect(tokenize('git commit -m "feat: hello world"')).toEqual([
      "git", "commit", "-m", "feat: hello world",
    ]);
    expect(tokenize("git commit -m 'feat: hello world'")).toEqual([
      "git", "commit", "-m", "feat: hello world",
    ]);
  });

  it("never lets injected shell metacharacters split into extra tokens", () => {
    // This is the core security property: whatever ends up inside the quoted
    // slot stays ONE argv element, no matter what it contains.
    const tokens = tokenize(`git commit -m 'legit $(touch /tmp/pwned) more text'`);
    expect(tokens).toEqual(["git", "commit", "-m", "legit $(touch /tmp/pwned) more text"]);
  });
});

describe("splitChain", () => {
  it("returns a single segment for a plain command", () => {
    expect(splitChain("npm ci")).toEqual({ segments: ["npm ci"], ops: [] });
  });

  it("splits on top-level && and ||", () => {
    expect(splitChain("npm ci || npm install")).toEqual({
      segments: ["npm ci", "npm install"],
      ops: ["||"],
    });
    expect(splitChain("git init && git add .")).toEqual({
      segments: ["git init", "git add ."],
      ops: ["&&"],
    });
  });

  it("does not split on && / || that appear inside quotes", () => {
    const { segments, ops } = splitChain(`git commit -m 'a && b || c'`);
    expect(ops).toEqual([]);
    expect(segments).toEqual([`git commit -m 'a && b || c'`]);
  });
});

describe("isSafeArgv", () => {
  it("allows known install commands", () => {
    expect(isSafeArgv(["npm", "install"])).toBe(true);
    expect(isSafeArgv(["npm", "ci"])).toBe(true);
    expect(isSafeArgv(["yarn"])).toBe(true);
    expect(isSafeArgv(["yarn", "install"])).toBe(true);
    expect(isSafeArgv(["pnpm", "i"])).toBe(true);
    expect(isSafeArgv(["bun", "install"])).toBe(true);
  });

  it("allows git init / add / commit -m <message> with any message content", () => {
    expect(isSafeArgv(["git", "init"])).toBe(true);
    expect(isSafeArgv(["git", "add", "."])).toBe(true);
    expect(isSafeArgv(["git", "commit", "-m", "$(touch /tmp/pwned)"])).toBe(true);
  });

  it("rejects arbitrary commands not on the allowlist", () => {
    expect(isSafeArgv(["rm", "-rf", "/"])).toBe(false);
    expect(isSafeArgv(["curl", "http://evil.example"])).toBe(false);
    expect(isSafeArgv(["npm", "run", "postinstall-evil"])).toBe(false);
    expect(isSafeArgv(["git", "push", "--force"])).toBe(false);
  });

  it("rejects empty argv", () => {
    expect(isSafeArgv([])).toBe(false);
  });
});
