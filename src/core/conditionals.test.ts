import { describe, it, expect, vi, afterEach } from "vitest";
import {
  processConditionals,
  shouldWriteFile,
  isTruthy,
  evaluateCondition,
  processHandlebarsConditionals,
  processVariableHandlebarsConditionals,
} from "./conditionals.js";
import * as log from "./log.js";

describe("isTruthy", () => {
  it("treats booleans as-is", () => {
    expect(isTruthy(true)).toBe(true);
    expect(isTruthy(false)).toBe(false);
  });

  it("treats \"yes\" and arbitrary choice values as truthy", () => {
    expect(isTruthy("yes")).toBe(true);
    expect(isTruthy("postgres")).toBe(true);
    expect(isTruthy("github")).toBe(true);
  });

  it("treats \"\", \"no\", \"none\", \"false\" (any case) as falsy", () => {
    expect(isTruthy("")).toBe(false);
    expect(isTruthy("no")).toBe(false);
    expect(isTruthy("NO")).toBe(false);
    expect(isTruthy("none")).toBe(false);
    expect(isTruthy("false")).toBe(false);
  });

  it("treats undefined as falsy", () => {
    expect(isTruthy(undefined)).toBe(false);
  });
});

describe("evaluateCondition", () => {
  it("evaluates bare truthy/negated variables", () => {
    expect(evaluateCondition("darkMode", { darkMode: "yes" })).toBe(true);
    expect(evaluateCondition("darkMode", { darkMode: "no" })).toBe(false);
    expect(evaluateCondition("!darkMode", { darkMode: "no" })).toBe(true);
  });

  it("evaluates var == value / var != value against raw choice values", () => {
    expect(evaluateCondition("database == postgres", { database: "postgres" })).toBe(true);
    expect(evaluateCondition("database == postgres", { database: "sqlite" })).toBe(false);
    expect(evaluateCondition("database != postgres", { database: "sqlite" })).toBe(true);
  });

  it("accepts {{var}}-wrapped variable names (hooks.yaml's `when:` grammar)", () => {
    expect(evaluateCondition("{{deploy}} == vercel", { deploy: "vercel" })).toBe(true);
    expect(evaluateCondition("{{deploy}} == vercel", { deploy: "netlify" })).toBe(false);
  });

  it("defaults unrecognized syntax to true and logs a debug message", () => {
    const spy = vi.spyOn(log, "debug").mockImplementation(() => {});
    expect(evaluateCondition("!!!nonsense&&&", {})).toBe(true);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("processConditionals", () => {
  afterEach(() => vi.restoreAllMocks());

  it("keeps content inside a truthy // #if block and drops it when falsy", () => {
    const content = "before\n// #if darkMode\nkept\n// #endif\nafter";
    expect(processConditionals(content, { darkMode: true })).toBe("before\nkept\nafter");
    expect(processConditionals(content, { darkMode: false })).toBe("before\nafter");
  });

  it("supports negation", () => {
    const content = "// #if !darkMode\nkept\n// #endif";
    expect(processConditionals(content, { darkMode: false })).toBe("kept");
    expect(processConditionals(content, { darkMode: true })).toBe("");
  });

  it("supports var == value comparisons (the nextjs-saas grammar)", () => {
    const content = [
      "// #if database == sqlite",
      'provider = "sqlite"',
      "// #endif",
      "// #if database == postgres",
      'provider = "postgresql"',
      "// #endif",
    ].join("\n");

    expect(processConditionals(content, { database: "sqlite" })).toBe('provider = "sqlite"');
    expect(processConditionals(content, { database: "postgres" })).toBe('provider = "postgresql"');
  });

  it("supports JSX {/* */} comments", () => {
    const content = "{/* #if auth == github */}\n<GitHubButton />\n{/* #endif */}";
    expect(processConditionals(content, { auth: "github" })).toBe("<GitHubButton />");
    expect(processConditionals(content, { auth: "google" })).toBe("");
  });

  it("supports HTML <!-- --> comments (needed for .astro files)", () => {
    const content = "<!-- #if darkMode -->\n<Toggle />\n<!-- #endif -->";
    expect(processConditionals(content, { darkMode: true })).toBe("<Toggle />");
    expect(processConditionals(content, { darkMode: false })).toBe("");
  });

  it("supports bare #-prefixed lines (needed for .env files)", () => {
    const content = "#if database == postgres\nDATABASE_URL=postgres://...\n#endif";
    expect(processConditionals(content, { database: "postgres" })).toBe("DATABASE_URL=postgres://...");
    expect(processConditionals(content, { database: "sqlite" })).toBe("");
  });

  it("supports plain /* */ comments", () => {
    const content = "/* #if tailwind */\n.dark {}\n/* #endif */";
    expect(processConditionals(content, { tailwind: true })).toBe(".dark {}");
  });

  it("handles nested blocks (all must be true to keep)", () => {
    const content = "// #if a\n// #if b\ninner\n// #endif\n// #endif";
    expect(processConditionals(content, { a: true, b: true })).toBe("inner");
    expect(processConditionals(content, { a: true, b: false })).toBe("");
  });

  it("warns on unclosed blocks but still returns partial content", () => {
    const spy = vi.spyOn(log, "warn").mockImplementation(() => {});
    const result = processConditionals("// #if darkMode\nkept", { darkMode: true });
    expect(result).toBe("kept");
    expect(spy).toHaveBeenCalledWith(expect.stringContaining("Unclosed"));
  });
});

describe("shouldWriteFile", () => {
  it("gates postcss/tailwind config files on context.tailwind", () => {
    expect(shouldWriteFile("postcss.config.cjs", { tailwind: true })).toBe(true);
    expect(shouldWriteFile("postcss.config.cjs", { tailwind: false })).toBe(false);
    expect(shouldWriteFile("tailwind.config.js", { tailwind: false })).toBe(false);
  });

  it("gates .test. files on context.testing when the template declares it", () => {
    expect(shouldWriteFile("src/foo.test.ts", { testing: true })).toBe(true);
    expect(shouldWriteFile("src/foo.test.ts", { testing: false })).toBe(false);
  });

  it("always includes .test. files when the template has no testing variable at all", () => {
    // api-express has no `testing` var — context.testing is undefined, not false.
    expect(shouldWriteFile("tests/health.test.ts", {})).toBe(true);
  });

  it("always writes unrelated files", () => {
    expect(shouldWriteFile("src/index.ts", {})).toBe(true);
  });
});

describe("processHandlebarsConditionals", () => {
  it("keeps/drops {{#if var}} blocks based on truthiness", () => {
    expect(processHandlebarsConditionals('a{{#if x}},"b"{{/if}}', { x: true })).toBe('a,"b"');
    expect(processHandlebarsConditionals('a{{#if x}},"b"{{/if}}', { x: false })).toBe("a");
  });
});

describe("processVariableHandlebarsConditionals", () => {
  it("keeps/drops {{#if (eq var \"value\")}} blocks based on equality", () => {
    const tpl = '{{#if (eq platform "mac")}}"mac": {}{{/if}}';
    expect(processVariableHandlebarsConditionals(tpl, { platform: "mac" })).toBe('"mac": {}');
    expect(processVariableHandlebarsConditionals(tpl, { platform: "windows" })).toBe("");
  });
});
