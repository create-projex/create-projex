import type { ConditionalContext } from "../types.js";
import * as log from "./log.js";

/**
 * Truthiness for conditional values. Booleans are used as-is; strings follow
 * the convention used throughout the templates where "yes" means on and
 * ""/"no"/"none"/"false" mean off (e.g. a `comments` choice var of "none").
 * Anything else (e.g. a choice value like "postgres" or "github") counts as
 * truthy — it's a real, selected value.
 */
export function isTruthy(value: string | boolean | undefined): boolean {
  if (typeof value === "boolean") return value;
  if (value === undefined) return false;
  const normalized = value.toLowerCase();
  return normalized !== "" && normalized !== "no" && normalized !== "none" && normalized !== "false";
}

/**
 * Evaluate a single condition string against a context. Supports:
 *   - `var` / `!var`               — truthiness (see isTruthy)
 *   - `var == value` / `var != value` — equality against the variable's raw value
 * The variable name may optionally be wrapped in `{{ }}` (used by hooks.yaml's
 * `when:` clauses, e.g. `{{deploy}} == vercel`) — both forms are accepted so
 * template authors don't have to remember which grammar applies where.
 */
export function evaluateCondition(condition: string, context: Record<string, string | boolean | undefined>): boolean {
  const trimmed = condition.trim();

  const eqMatch = trimmed.match(/^\{{0,2}(\w+)\}{0,2}\s*(==|!=)\s*(.+)$/);
  if (eqMatch) {
    const [, varName, operator, rawValue] = eqMatch;
    const expected = rawValue.trim().replace(/^["']|["']$/g, "");
    const equal = String(context[varName] ?? "") === expected;
    return operator === "==" ? equal : !equal;
  }

  const bareMatch = trimmed.match(/^\{{0,2}(!?)(\w+)\}{0,2}$/);
  if (bareMatch) {
    const [, negate, varName] = bareMatch;
    const truthy = isTruthy(context[varName]);
    return negate === "!" ? !truthy : truthy;
  }

  log.debug(`Unrecognized condition format: ${condition}`);
  return true;
}

/**
 * Process conditional blocks in text content.
 * Supports `#if condition` / `#endif` inside `//`, `/* *\/`, JSX `{/* *\/}`,
 * HTML `<!-- -->` comments (needed for .astro files), and bare `#`-prefixed
 * lines (needed for .env/YAML/shell files, where `#if ...` is itself
 * already a valid `#`-comment).
 * `condition` may be `var`, `!var`, `var == value`, or `var != value`.
 */
export function processConditionals(content: string, context: ConditionalContext): string {
  const lines = content.split('\n');
  const result: string[] = [];
  const stack: { condition: string; keep: boolean }[] = [];

  const ifMatch = /^(?:\/\/|\{\s*\/\*|\/\*|<!--|)\s*#if\s+(.+?)\s*(?:\*\/\s*\}|\*\/|-->)?$/;
  const endifMatch = /^(?:\/\/|\{\s*\/\*|\/\*|<!--|)\s*#endif\s*(?:\*\/\s*\}|\*\/|-->)?$/;

  for (const line of lines) {
    const trimmed = line.trim();

    const ifResult = trimmed.match(ifMatch);
    if (ifResult) {
      const [, condition] = ifResult;
      stack.push({ condition, keep: evaluateCondition(condition, context) });
      continue;
    }

    if (endifMatch.test(trimmed)) {
      if (stack.length > 0) {
        stack.pop();
      }
      continue;
    }

    const shouldKeep = stack.length === 0 || stack.every(item => item.keep);
    if (shouldKeep) {
      result.push(line);
    }
  }

  if (stack.length > 0) {
    log.warn(`Unclosed #if block(s) for condition(s): ${stack.map(s => s.condition).join(', ')}`);
  }

  return result.join('\n');
}

/**
 * Check if a file should be written based on conditional context.
 * The `.test.` gate only applies when the template actually declares a
 * `testing` variable (i.e. context.testing is defined) — templates with no
 * such variable (e.g. api-express) always ship their test files.
 */
export function shouldWriteFile(filePath: string, context: ConditionalContext): boolean {
  if (filePath.includes('postcss.config') || filePath.includes('tailwind.config')) {
    return isTruthy(context.tailwind);
  }

  if (filePath.includes('.test.')) {
    if (context.testing === undefined) return true;
    return isTruthy(context.testing);
  }

  return true;
}

/**
 * Process {{#if condition}} ... {{/if}} blocks.
 */
export function processHandlebarsConditionals(content: string, context: ConditionalContext): string {
  const ifPattern = /\{\{#if\s+(\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g;
  return content.replace(ifPattern, (_match, conditionName, block) => {
    return isTruthy(context[conditionName]) ? block : '';
  });
}

/**
 * Process {{#if (eq variable "value")}} ... {{/if}} blocks.
 */
export function processVariableHandlebarsConditionals(content: string, context: Record<string, string | boolean | undefined>): string {
  const eqPattern = /\{\{#if\s+\(eq\s+(\w+)\s+"([^"]+)"\)\}\}([\s\S]*?)\{\{\/if\}\}/g;
  return content.replace(eqPattern, (_match, variableName, expectedValue, block) => {
    const actualValue = context[variableName];
    return actualValue === expectedValue ? block : '';
  });
}
