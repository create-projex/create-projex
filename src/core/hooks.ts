import path from "path";
import { spawn } from "child_process";
import { parse as parseYaml } from "yaml";
import { readTextFile, pathExists } from "./fs.js";
import { renderVariables } from "./variables.js";
import { evaluateCondition } from "./conditionals.js";
import type { HooksConfig, VariableContext, TemplateManifest, PackageManager } from "../types.js";
import * as log from "./log.js";

type ChainOp = "&&" | "||";

/**
 * Split a shell-like command string on top-level (unquoted) `&&`/`||`
 * operators, without interpreting anything else. Quoted sections are kept
 * intact (including the operator text inside them, which is never treated
 * as a separator).
 */
export function splitChain(command: string): { segments: string[]; ops: ChainOp[] } {
  const segments: string[] = [];
  const ops: ChainOp[] = [];
  let current = "";
  let quote: string | null = null;
  let i = 0;

  while (i < command.length) {
    const ch = command[i];

    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      i++;
      continue;
    }

    if ((ch === "&" && command[i + 1] === "&") || (ch === "|" && command[i + 1] === "|")) {
      segments.push(current.trim());
      ops.push(command.slice(i, i + 2) as ChainOp);
      current = "";
      i += 2;
      continue;
    }

    current += ch;
    i++;
  }

  segments.push(current.trim());
  return { segments, ops };
}

/**
 * Tokenize a single command segment into an argv array, respecting single
 * and double quotes. This runs BEFORE variable substitution so the shape of
 * the command (how many arguments, where they fall) is fixed by the
 * template author, not by whatever a variable happens to contain.
 */
export function tokenize(segment: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: string | null = null;
  let started = false;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];

    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
      continue;
    }

    if (/\s/.test(ch)) {
      if (started) {
        tokens.push(current);
        current = "";
        started = false;
      }
      continue;
    }

    current += ch;
    started = true;
  }

  if (started) tokens.push(current);
  return tokens;
}

/**
 * Whitelist check on a parsed argv array — never on a raw string. Each
 * variable slot has already been substituted into a single argv element by
 * the time this runs, so there is no way for a substituted value to change
 * which command actually gets invoked.
 */
export function isSafeArgv(argv: string[]): boolean {
  if (argv.length === 0) return false;
  const [cmd, ...rest] = argv;

  // bare "yarn" == "yarn install"
  if (cmd === "yarn" && rest.length === 0) return true;

  const installSubcommands: Record<string, string[]> = {
    npm: ["install", "ci", "i"],
    yarn: ["install"],
    pnpm: ["install", "i"],
    bun: ["install", "i"],
  };
  if (rest.length === 1 && installSubcommands[cmd]?.includes(rest[0])) return true;

  if (cmd === "git") {
    if (rest.length === 1 && rest[0] === "init") return true;
    if (rest[0] === "add" && rest.length >= 1) return true; // git add ., git add <files...>
    if (rest[0] === "commit" && rest[1] === "-m" && rest.length === 3) return true; // git commit -m "<message>"
  }

  return false;
}

/**
 * Substitute the package manager prefix in an install command's argv.
 * e.g. ["npm", "ci"] → ["bun", "install"] when pm = "bun"
 */
function substitutePackageManager(argv: string[], pm: PackageManager): string[] {
  if (pm === "npm") return argv;

  const isNpmInstall = argv[0] === "npm" && argv.length === 2 && ["ci", "install", "i"].includes(argv[1]);
  if (!isNpmInstall) return argv;

  switch (pm) {
    case "yarn": return ["yarn", "install"];
    case "pnpm": return ["pnpm", "install"];
    case "bun": return ["bun", "install"];
    default: return argv;
  }
}

function isInstallArgv(argv: string[]): boolean {
  return ["npm", "yarn", "pnpm", "bun"].includes(argv[0]);
}

async function executeArgv(argv: string[], cwd: string): Promise<boolean> {
  const [cmd, ...args] = argv;
  const displayCommand = argv.join(" ");

  return new Promise((resolve) => {
    if (isInstallArgv(argv)) {
      log.info("📦 Installing dependencies... (this may take a moment)");
    } else if (cmd === "git" && args[0] === "init") {
      log.info("🔧 Setting up git repository...");
    } else {
      log.step(`→ Running: ${displayCommand}`);
    }

    const child = spawn(cmd, args, {
      shell: false,
      cwd,
      stdio: ["inherit", "pipe", "pipe"],
    });

    let hasInstallSuccess = false;

    child.stdout?.on("data", (data) => {
      const output = data.toString();

      if (output.startsWith("npm error") && output.includes("EUSAGE")) {
        return;
      }

      if (output.includes("added") && output.includes("packages")) {
        hasInstallSuccess = true;
        const matches = output.match(/added (\d+) packages/);
        const packageCount = matches ? matches[1] : "packages";
        log.success(`✅ Successfully installed ${packageCount} packages!`);
        return;
      }

      // bun install success line
      if (output.includes("packages installed") || output.match(/\d+\s+packages\s+installed/)) {
        hasInstallSuccess = true;
        log.success("✅ Dependencies installed!");
        return;
      }

      if (output.includes("vulnerabilities") || output.includes("npm audit")) {
        return;
      }

      if (!output.startsWith("npm error") && !output.startsWith("npm WARN")) {
        process.stdout.write(output);
      }
    });

    child.stderr?.on("data", (data) => {
      const output = data.toString();

      if (
        output.includes("npm error code EUSAGE") ||
        output.includes("npm ci") ||
        output.includes("package-lock.json") ||
        output.includes('Run "npm help ci"')
      ) {
        return;
      }

      if (output.startsWith("npm WARN") || output.startsWith("npm error")) {
        return;
      }

      process.stderr.write(output);
    });

    child.on("exit", (code) => {
      if (code === 0) {
        if (isInstallArgv(argv) && !hasInstallSuccess) {
          log.success("✅ Dependencies are ready!");
        }
        resolve(true);
      } else {
        if (isInstallArgv(argv)) {
          log.error("❌ Failed to install dependencies. Please check your internet connection and try again.");
        } else if (cmd === "git") {
          log.warn("ℹ️  Git setup had issues, but you can set it up manually later.");
        } else {
          log.warn(`⚠️  Setup step had issues: ${displayCommand}`);
        }
        resolve(false);
      }
    });

    child.on("error", (error) => {
      log.error(`❌ Failed to run command: ${error.message}`);
      resolve(false);
    });
  });
}

/**
 * Run one hook's `run:` string. The string may chain multiple commands with
 * `&&`/`||`, e.g. "git init && git add . && git commit -m '...'" or
 * "npm ci || npm install". Each segment is tokenized into argv BEFORE
 * variable substitution, then each token has its `{{var}}` placeholders
 * filled in — a substituted value always lands as a single argv element, so
 * it can never be interpreted as a separate command or flag. Execution then
 * follows normal shell `&&`/`||` semantics but happens entirely in JS via
 * `spawn(..., { shell: false })` — no shell is ever invoked.
 */
async function runHookCommand(
  rawCommand: string,
  context: VariableContext,
  targetDir: string,
  pm: PackageManager
): Promise<boolean> {
  const { segments, ops } = splitChain(rawCommand);

  const argvs = segments.map((segment) => {
    let argv = tokenize(segment).map((token) => renderVariables(token, context));
    argv = substitutePackageManager(argv, pm);
    return argv;
  });

  if (argvs.some((argv) => !isSafeArgv(argv))) {
    if (argvs.some((argv) => argv[0] === "git")) {
      log.info("ℹ️  Git repository setup skipped for security. You can run 'git init' manually if needed.");
    } else {
      log.warn("⚠️  Skipped potentially unsafe command for your security");
    }
    return false;
  }

  let lastResult = true;
  for (let i = 0; i < argvs.length; i++) {
    if (i > 0) {
      const op = ops[i - 1];
      if (op === "&&" && !lastResult) break;
      if (op === "||" && lastResult) continue;
    }
    lastResult = await executeArgv(argvs[i], targetDir);
  }

  return lastResult;
}

async function runHookGroup(
  hooks: NonNullable<HooksConfig["install"]>,
  context: VariableContext,
  targetDir: string,
  pm: PackageManager = "npm"
): Promise<void> {
  for (const hook of hooks) {
    if (!hook.run) continue;

    const ok = await runHookCommand(hook.run, context, targetDir, pm);
    if (!ok) {
      const isInstallCmd = /^(npm|yarn|pnpm|bun)\b/.test(hook.run.trim());
      if (isInstallCmd) {
        log.warn("⚠️  Dependency installation had issues, but your project should still work.");
      } else if (hook.run.includes("git")) {
        log.warn("ℹ️  Git setup had issues, but you can set it up manually later.");
      }
    }
  }
}

export async function loadHooks(templatePath: string): Promise<HooksConfig | null> {
  const hooksPath = path.join(templatePath, "hooks.yaml");

  if (!(await pathExists(hooksPath))) {
    log.debug("No hooks.yaml found");
    return null;
  }

  try {
    const content = await readTextFile(hooksPath);
    const hooks = parseYaml(content) as HooksConfig;
    log.debug(`Loaded hooks from ${hooksPath}`);
    return hooks;
  } catch (error) {
    log.warn(`Failed to parse hooks.yaml: ${error}`);
    return null;
  }
}

export async function executeHooks(
  hooks: HooksConfig,
  context: VariableContext,
  targetDir: string,
  manifest?: TemplateManifest,
  pm: PackageManager = "npm"
): Promise<void> {
  if (hooks.install && hooks.install.length > 0) {
    log.info("Running installation hooks...");
    await runHookGroup(hooks.install, context, targetDir, pm);
  }

  if (hooks.git && hooks.git.length > 0) {
    log.info("Running git hooks...");
    await runHookGroup(hooks.git, context, targetDir, pm);
  }

  // Run postCreate.safe commands from the manifest (additive to hooks.yaml)
  if (manifest?.postCreate?.safe && manifest.postCreate.safe.length > 0) {
    log.debug("Running postCreate.safe commands from manifest...");
    const manifestHooks = manifest.postCreate.safe.map(cmd => ({ run: cmd }));
    await runHookGroup(manifestHooks, context, targetDir, pm);
  }
}

export function printHookMessages(
  hooks: HooksConfig,
  context: VariableContext
): void {
  if (hooks.notes) {
    log.nl();
    log.title("📝 Next Steps:");

    for (const note of hooks.notes) {
      if (note.text) {
        const text = renderVariables(note.text, context);
        log.info(text);
      }
    }
  }

  if (hooks.deploy) {
    const deployContext = context.deploy as string;

    if (deployContext && deployContext !== "none") {
      log.nl();
      log.title("🚀 Deploy Instructions:");

      // `when` is parsed structurally (var == value / var / !var) against
      // the raw context BEFORE rendering — not rendered-then-substring-
      // matched, which previously made unrelated deploy blocks print
      // whenever the rendered condition happened to contain the chosen
      // deploy target as a substring.
      for (const deployHook of hooks.deploy) {
        if (deployHook.when && deployHook.text && evaluateCondition(deployHook.when, context)) {
          const text = renderVariables(deployHook.text, context);
          log.info(text);
        }
      }
    }
  }
}
