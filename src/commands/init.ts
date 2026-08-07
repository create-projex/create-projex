import path from "path";
import prompts from "prompts";
import { spawn } from "child_process";
import { execSync } from "child_process";
import semver from "semver";
import * as log from "../core/log.js";
import * as fs from "../core/fs.js";
import { discoverTemplates, getTemplateDir, validateTemplate } from "../core/templates.js";
import { renderVariables, renderPath, validateProjectName, sanitizeProjectName, getPatternErrorMessage } from "../core/variables.js";
import { processConditionals, processHandlebarsConditionals, processVariableHandlebarsConditionals, shouldWriteFile, evaluateCondition } from "../core/conditionals.js";
import { loadHooks, executeHooks, printHookMessages } from "../core/hooks.js";
import { loadUserConfig } from "../core/config.js";
import type { InitOptions, VariableContext, ConditionalContext, TemplateVariable, TemplateCatalog, PackageManager } from "../types.js";

export async function initCommand(projectNameArg: string | undefined, options: InitOptions) {
  try {
    if (options.list) {
      await listTemplates();
      return;
    }

    if (options.info) {
      await showTemplateInfo(options.info);
      return;
    }

    log.title("🚀 create-projex");
    log.nl();

    // Load user config (~/.projexrc) as baseline defaults
    const userConfig = await loadUserConfig();

    // Discover templates once — reuse the list instead of calling discoverTemplates twice
    const templates = await discoverTemplates();

    if (templates.length === 0) {
      log.error("No templates found. Make sure templates/ directory exists.");
      process.exit(1);
    }

    const templateId = await resolveTemplate(options.template, templates, options.nonInteractive);
    const template = templates.find(t => t.id === templateId) ?? null;

    if (!template) {
      log.error(`Template not found: ${templateId}`);
      process.exit(1);
    }

    if (!(await validateTemplate(template))) {
      log.error(`Invalid template: ${templateId}`);
      process.exit(1);
    }

    // Check template's Node.js requirement
    if (template.manifest.requires?.node) {
      if (!semver.satisfies(process.version, template.manifest.requires.node)) {
        log.error(`Template "${template.displayName}" requires Node.js ${template.manifest.requires.node} (current: ${process.version})`);
        process.exit(1);
      }
    }

    log.info(`Using template: ${template.displayName}`);

    // Resolve package manager: CLI flag > .projexrc > npm
    const pm: PackageManager = options.pm ?? userConfig.packageManager ?? "npm";
    const validPackageManagers: PackageManager[] = ["npm", "yarn", "pnpm", "bun"];
    if (!validPackageManagers.includes(pm)) {
      log.error(`Invalid value "${pm}" for --pm. Expected one of: ${validPackageManagers.join(", ")}`);
      process.exit(1);
    }
    if (pm !== "npm") {
      log.info(`Using package manager: ${pm}`);
    }

    // Apply .projexrc defaults into options (lowest priority — CLI flags win)
    const mergedOptions: InitOptions = {
      fullName:  options.fullName  ?? userConfig.fullName,
      email:     options.email     ?? userConfig.email,
      github:    options.github    ?? userConfig.github,
      linkedin:  options.linkedin  ?? userConfig.linkedin,
      ...options,
    };

    const context = await collectVariables(projectNameArg, mergedOptions, template.manifest.vars);

    // Validate / sanitize project name
    const projectName = context.projectName as string;
    if (!validateProjectName(projectName)) {
      const sanitized = sanitizeProjectName(projectName);
      log.warn(`Project name "${projectName}" is invalid. Using "${sanitized}" instead.`);
      context.projectName = sanitized;
    }

    // Inject packageManager into context for use in template files
    context.packageManager = pm;

    const targetDir = path.resolve(options.dir || `./${context.projectName}`);

    if (options.dir) {
      const relativeToCwd = path.relative(process.cwd(), targetDir);
      if (relativeToCwd.startsWith("..")) {
        log.warn(`⚠️  --dir resolves outside the current directory: ${targetDir}`);
      }
    }

    if (options.dryRun) {
      await dryRun(template, context, buildConditionalContext(template, context));
      return;
    }

    // Create or verify target directory
    if (await fs.pathExists(targetDir)) {
      if (!(await fs.isDirEmpty(targetDir))) {
        log.error(`Directory is not empty: ${targetDir}`);
        process.exit(1);
      }
    } else {
      await fs.ensureDir(targetDir);
    }

    log.info(`Creating project in: ${targetDir}`);

    const conditionalContext = buildConditionalContext(template, context);
    log.debug(`Conditional context: ${JSON.stringify(conditionalContext)}`);

    await copyTemplate(template, targetDir, context, conditionalContext);
    await ensureGitignore(targetDir);

    const hooks = await loadHooks(template.path);
    if (hooks) {
      await executeHooks(hooks, context, targetDir, template.manifest, pm);
      printHookMessages(hooks, context);
    } else {
      // No hooks.yaml — still run postCreate.safe from the manifest
      await executeHooks({}, context, targetDir, template.manifest, pm);
    }

    log.nl();
    log.success(`🎉 Your ${template.displayName} "${context.projectName}" is ready!`);

    await postCreationFlow(targetDir, context, options, template);

  } catch (error) {
    log.nl();
    log.error("❌ Something went wrong creating your project.");
    log.info("💡 Try running the command again, or check if you have enough disk space.");
    if (options.debug) {
      log.debug(`Error details: ${error}`);
    }
    process.exit(1);
  }
}

function buildConditionalContext(template: TemplateCatalog, context: VariableContext): ConditionalContext {
  // Start from manifest-declared defaults (e.g. tailwind always on for certain
  // templates that never expose it as a prompted variable), then pass every
  // collected variable's raw value straight through. This makes #if blocks
  // work for ANY template variable — not just a fixed, hand-maintained list —
  // and lets #if var == value compare against a real choice value like
  // "postgres" or "github" instead of only ever seeing true/false.
  const conditionalContext: ConditionalContext = { ...(template.manifest.defaultConditionals ?? {}) };

  for (const [key, value] of Object.entries(context)) {
    conditionalContext[key] = value;
  }

  return conditionalContext;
}

async function listTemplates() {
  const templates = await discoverTemplates();

  if (templates.length === 0) {
    log.warn("No templates found");
    return;
  }

  log.title("Available templates:");
  log.nl();

  for (const template of templates) {
    log.info(`${template.id}`);
    log.step(`${template.displayName} (v${template.version})`);
    if (template.manifest.description) {
      log.step(`  ${template.manifest.description}`);
    }
  }
}

async function showTemplateInfo(templateId: string) {
  const templates = await discoverTemplates();
  const template = templates.find(t => t.id === templateId) ?? null;

  if (!template) {
    log.error(`Template not found: ${templateId}`);
    return;
  }

  log.title(`Template: ${template.displayName}`);
  log.info(`ID: ${template.id}`);
  log.info(`Version: ${template.version}`);

  if (template.manifest.description) {
    log.info(`Description: ${template.manifest.description}`);
  }

  if (template.manifest.requires?.node) {
    log.info(`Requires Node: ${template.manifest.requires.node}`);
  }

  if (template.manifest.vars.length > 0) {
    log.nl();
    log.title("Variables:");

    for (const variable of template.manifest.vars) {
      const defaultValue = variable.default || "(no default)";
      const type = variable.type || "text";

      log.info(`${variable.name}: ${variable.prompt || variable.name}`);
      log.step(`Type: ${type}, Default: ${defaultValue}`);

      if (variable.choices) {
        log.step(`Choices: ${variable.choices.join(", ")}`);
      }
    }
  }
}

async function resolveTemplate(
  templateOption: string | undefined,
  templates: TemplateCatalog[],
  nonInteractive: boolean | undefined
): Promise<string> {
  if (templateOption) {
    return templateOption;
  }

  if (templates.length === 1) {
    return templates[0].id;
  }

  if (nonInteractive) {
    log.error("Template must be specified in non-interactive mode (use -t <template-id>)");
    process.exit(1);
  }

  const response = await prompts({
    type: "select",
    name: "template",
    message: "Select a template:",
    choices: templates.map(t => ({
      title: t.displayName,
      value: t.id,
      description: t.manifest.description ?? `v${t.version}`,
    })),
  });

  if (!response.template) {
    log.error("Template selection cancelled");
    process.exit(1);
  }

  return response.template;
}

/**
 * Parse repeatable `--var key=value` flags into a lookup map. This is the
 * generic escape hatch for template-specific variables that have no
 * dedicated named CLI flag (e.g. `database`, `auth`, `permissions`,
 * `platform`) — without it those variables are only reachable via
 * interactive prompts, which makes `--non-interactive` unusable for any
 * template that declares custom variables.
 */
function parseVarFlags(varFlags: string[] | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const entry of varFlags ?? []) {
    const eqIndex = entry.indexOf("=");
    if (eqIndex === -1) {
      log.warn(`Ignoring malformed --var "${entry}" (expected key=value)`);
      continue;
    }
    const key = entry.slice(0, eqIndex);
    const value = entry.slice(eqIndex + 1);
    result[key] = value;
  }
  return result;
}

async function collectVariables(
  projectNameArg: string | undefined,
  options: InitOptions,
  variables: TemplateVariable[]
): Promise<VariableContext> {
  const context: VariableContext = {};
  const varFlags = parseVarFlags(options.var);

  for (const variable of variables) {
    if (variable.when) {
      if (!evaluateCondition(variable.when, context)) {
        continue;
      }
    }

    let value: string | undefined;

    // CLI argument (only for projectName)
    if (variable.name === "projectName" && projectNameArg) {
      value = projectNameArg;
    }

    // CLI option matching the variable name
    if (!value) {
      const optVal = options[variable.name as keyof InitOptions];
      if (optVal !== undefined && optVal !== false && optVal !== null) {
        value = String(optVal);
      }
    }

    // Generic --var key=value flag (below named flags, above --yes defaults)
    if (!value && varFlags[variable.name] !== undefined) {
      value = varFlags[variable.name];
    }

    // --name alias for projectName
    if (!value && variable.name === "projectName" && options.name) {
      value = options.name;
    }

    // --yes: use default without prompting
    if (!value && options.yes && variable.default) {
      value = variable.default;
    }

    // Interactive prompt
    if (!value) {
      if (options.nonInteractive) {
        log.error(`Missing required variable: ${variable.name}`);
        process.exit(1);
      }

      const promptConfig: prompts.PromptObject = {
        type: variable.type === "choice" ? "select" : "text",
        name: "value",
        message: variable.prompt || `Enter ${variable.name}:`,
        initial: variable.default,
      };

      if (variable.type === "choice" && variable.choices) {
        promptConfig.choices = variable.choices.map(choice => ({
          title: choice,
          value: choice,
        }));

        const defaultIndex = variable.choices.findIndex(c => c === variable.default);
        if (defaultIndex >= 0) {
          promptConfig.initial = defaultIndex;
        }
      }

      // Inline validation via prompts callback — user gets to re-enter instead of exiting
      if (variable.pattern) {
        const pattern = variable.pattern;
        const varName = variable.name;
        promptConfig.validate = (val: string) => {
          const regex = new RegExp(pattern);
          if (!regex.test(val)) {
            return getPatternErrorMessage(val, pattern, varName);
          }
          return true;
        };
      }

      const response = await prompts(promptConfig, {
        onCancel: () => {
          log.error("Input cancelled");
          process.exit(1);
        }
      });

      log.debug(`Prompt response for ${variable.name}: ${JSON.stringify(response.value)}`);

      value = response.value !== undefined ? response.value : variable.default;
    }

    // Post-prompt pattern validation for values provided via CLI flags
    if (value && variable.pattern) {
      const regex = new RegExp(variable.pattern);
      if (!regex.test(value)) {
        log.error(getPatternErrorMessage(value, variable.pattern, variable.name));
        process.exit(1);
      }
    }

    // Choice validation for values provided via CLI flags (interactive
    // prompts already constrain selection to the declared choices, but a
    // --flag can carry anything, e.g. --pm foobar or --deploy nonsense)
    if (value && variable.type === "choice" && variable.choices && !variable.choices.includes(value)) {
      log.error(`Invalid value "${value}" for --${variable.name}. Expected one of: ${variable.choices.join(", ")}`);
      process.exit(1);
    }

    context[variable.name] = value || variable.default || "";
  }

  return context;
}

async function dryRun(
  template: TemplateCatalog,
  context: VariableContext,
  conditionalContext: ConditionalContext
): Promise<void> {
  log.nl();
  log.title("🔍 Dry run — files that would be created:");
  log.nl();

  const templateDir = getTemplateDir(template);
  const files = await fs.walkDir(templateDir);
  let count = 0;

  for (const srcFile of files) {
    const relativePath = path.relative(templateDir, srcFile);
    const processedPath = renderPath(relativePath, context);

    if (!shouldWriteFile(processedPath, conditionalContext)) {
      log.debug(`  [skip] ${processedPath}`);
      continue;
    }

    log.step(processedPath);
    count++;
  }

  log.nl();
  log.info(`${count} file(s) would be created in ./${context.projectName}`);
  log.info("Run without --dry-run to scaffold the project.");
}

async function copyTemplate(
  template: TemplateCatalog,
  targetDir: string,
  context: VariableContext,
  conditionalContext: ConditionalContext
) {
  const templateDir = getTemplateDir(template);
  log.info("Copying template files...");

  const files = await fs.walkDir(templateDir);

  for (const srcFile of files) {
    const relativePath = path.relative(templateDir, srcFile);
    const processedDestPath = renderPath(relativePath, context);
    const finalDestPath = path.join(targetDir, processedDestPath);

    if (!shouldWriteFile(processedDestPath, conditionalContext)) {
      log.debug(`Skipping conditional file: ${processedDestPath}`);
      continue;
    }

    if (fs.isBinaryFile(srcFile)) {
      log.debug(`Copying binary file: ${relativePath}`);
      await fs.copyFile(srcFile, finalDestPath);
    } else {
      log.debug(`Processing text file: ${relativePath}`);
      let content = await fs.readTextFile(srcFile);

      if (srcFile.endsWith("package.json") || srcFile.endsWith("manifest.json")) {
        content = processHandlebarsConditionals(content, conditionalContext);
        content = processVariableHandlebarsConditionals(content, context);
      }

      if (srcFile.endsWith("tailwind.config.cjs") || srcFile.endsWith("tailwind.config.js")) {
        content = processVariableHandlebarsConditionals(content, context);
      }

      content = processConditionals(content, conditionalContext);
      content = renderVariables(content, context);

      await fs.writeTextFile(finalDestPath, content);
    }
  }
}

async function ensureGitignore(targetDir: string) {
  const gitignorePath = path.join(targetDir, ".gitignore");

  const requiredEntries = ["node_modules", "dist", ".env*", ".DS_Store"];

  let content = "";
  if (await fs.pathExists(gitignorePath)) {
    content = await fs.readTextFile(gitignorePath);
  }

  // Normalize CRLF so comparisons work on Windows-style files
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  let modified = false;

  for (const entry of requiredEntries) {
    if (!lines.includes(entry)) {
      lines.push(entry);
      modified = true;
    }
  }

  if (modified) {
    await fs.writeTextFile(gitignorePath, lines.join("\n"));
  }
}

async function postCreationFlow(
  targetDir: string,
  context: VariableContext,
  options: InitOptions,
  template: TemplateCatalog
) {
  log.nl();
  log.title("🚀 Get started:");
  log.info(`  📁 cd ${path.relative(process.cwd(), targetDir)}`);

  // Template-specific hint from manifest, or a generic fallback
  const hint = template.manifest.hint;
  if (hint) {
    log.info(`  📝 ${hint}`);
  } else {
    log.info("  📝 Customize your project files to get started.");
  }

  // Code editor selection
  log.nl();
  log.title("💻 Code Editor:");

  if (options.openVscode) {
    await openInEditor(targetDir, { name: "VS Code", value: "vscode", command: "code", args: [], isInstalled: true });
  } else if (!options.nonInteractive && !options.yes) {
    const installedEditors = await detectInstalledEditors();
    const editorChoices = [];

    for (const editor of installedEditors) {
      editorChoices.push({ title: `Open in ${editor.name}`, value: editor.value });
    }

    editorChoices.push(
      { title: "Open in current directory (for terminal editors)", value: "terminal" },
      { title: "Skip - I'll open it myself", value: "skip" }
    );

    if (editorChoices.length > 2) {
      const editorResponse = await prompts({
        type: "select",
        name: "editor",
        message: "Would you like to open the project in a code editor?",
        choices: editorChoices,
        initial: 0
      });

      if (editorResponse.editor && editorResponse.editor !== "terminal" && editorResponse.editor !== "skip") {
        const selectedEditor = installedEditors.find(e => e.value === editorResponse.editor);
        if (selectedEditor) {
          await openInEditor(targetDir, selectedEditor);
        }
      } else if (editorResponse.editor === "terminal") {
        log.info(`Run: cd ${path.relative(process.cwd(), targetDir)}`);
      }
    } else {
      log.info("No GUI editors detected. Open the project manually in your preferred editor.");
    }
  }

  // Gemini CLI AI assistance
  log.nl();
  log.title("🤖 AI Assistant:");
  log.info("Need help customizing? You can use Gemini CLI for AI assistance.");

  if (!options.nonInteractive && !options.yes) {
    const aiResponse = await prompts({
      type: "confirm",
      name: "useAI",
      message: "Would you like to use Gemini CLI for AI assistance?",
      initial: false
    });

    if (aiResponse.useAI) {
      const isGeminiInstalled = await checkGeminiCLIInstalled();

      if (!isGeminiInstalled) {
        const installResponse = await prompts({
          type: "confirm",
          name: "installGemini",
          message: "Gemini CLI not found. Install it now?",
          initial: true
        });

        if (installResponse.installGemini) {
          try {
            await installGeminiCLI();
          } catch {
            log.warn("Could not install Gemini CLI automatically.");
            log.info("  npm install -g @google/gemini-cli");
            return;
          }
        } else {
          log.info("Install later with: npm install -g @google/gemini-cli");
          return;
        }
      } else {
        log.success("Gemini CLI is already installed!");
      }

      const runNowResponse = await prompts({
        type: "confirm",
        name: "runNow",
        message: "Run Gemini CLI now?",
        initial: true
      });

      if (runNowResponse.runNow) {
        try {
          await runGeminiCLI(targetDir);
        } catch {
          log.warn("Could not run Gemini CLI automatically.");
          log.info("  cd " + path.relative(process.cwd(), targetDir) + " && gemini");
        }
      }
    }
  }

  // Development server
  log.nl();
  log.title("🌐 Development Server:");

  if (!options.nonInteractive && !options.yes) {
    const devResponse = await prompts({
      type: "confirm",
      name: "startDev",
      message: "Start the development server now?",
      initial: true
    });

    if (devResponse.startDev) {
      log.info("🚀 Starting development server...");
      await runDevServer(targetDir, options.pm ?? "npm");
    } else {
      log.info("Start it later with: npm run dev");
    }
  } else {
    log.info("Start the development server with: npm run dev");
  }

  log.nl();
  log.success("🎉 All set! Happy coding!");
}

async function runGeminiCLI(targetDir: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn("gemini", [], { cwd: targetDir, stdio: "inherit" });
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Gemini CLI exited with code ${code}`));
    });
    child.on("error", reject);
  });
}

async function runDevServer(targetDir: string, pm: PackageManager) {
  try {
    log.info("Installing dependencies first...");

    const installCmd = pm === "npm" ? ["install"] : pm === "bun" ? ["install"] : ["install"];
    const installBin = pm;

    const installChild = spawn(installBin, installCmd, { cwd: targetDir, stdio: "inherit" });

    await new Promise<void>((resolve, reject) => {
      installChild.on("close", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`${pm} install failed with code ${code}`));
      });
      installChild.on("error", reject);
    });

    log.success("Dependencies installed!");
    log.info("Starting development server...");

    const devChild = spawn(pm === "bun" ? "bun" : pm, pm === "bun" ? ["run", "dev"] : ["run", "dev"], {
      cwd: targetDir,
      stdio: "inherit"
    });

    log.info("💡 Press Ctrl+C to stop the server when you're done");
    devChild.on("error", () => {
      log.warn("Could not start dev server automatically.");
    });

  } catch {
    const relDir = path.relative(process.cwd(), targetDir);
    log.warn("Could not start development server automatically. Run manually:");
    log.info(`  cd ${relDir}`);
    log.info(`  ${pm} install`);
    log.info(`  ${pm} run dev`);
  }
}

interface CodeEditor {
  name: string;
  value: string;
  command: string;
  args: string[];
  isInstalled: boolean;
}

async function detectInstalledEditors(): Promise<CodeEditor[]> {
  const editors: CodeEditor[] = [
    { name: "VS Code",          value: "vscode",          command: "code",         args: [], isInstalled: false },
    { name: "VS Code Insiders", value: "vscode-insiders", command: "code-insiders",args: [], isInstalled: false },
    { name: "Cursor",           value: "cursor",           command: "cursor",       args: [], isInstalled: false },
    { name: "Windsurf",         value: "windsurf",         command: "windsurf",     args: [], isInstalled: false },
    { name: "Zed",              value: "zed",              command: "zed",          args: [], isInstalled: false },
    { name: "Sublime Text",     value: "sublime",          command: "subl",         args: [], isInstalled: false },
    { name: "IntelliJ IDEA",    value: "idea",             command: "idea",         args: [], isInstalled: false },
    { name: "WebStorm",         value: "webstorm",         command: "webstorm",     args: [], isInstalled: false },
    { name: "Vim",              value: "vim",              command: "vim",          args: [], isInstalled: false },
    { name: "Neovim",           value: "nvim",             command: "nvim",         args: [], isInstalled: false },
    { name: "Emacs",            value: "emacs",            command: "emacs",        args: [], isInstalled: false },
    { name: "Nano",             value: "nano",             command: "nano",         args: [], isInstalled: false },
  ];

  const lookupCmd = process.platform === "win32" ? "where" : "which";

  for (const editor of editors) {
    try {
      execSync(`${lookupCmd} ${editor.command}`, { stdio: "ignore" });
      editor.isInstalled = true;
    } catch {
      editor.isInstalled = false;
    }
  }

  return editors.filter(e => e.isInstalled);
}

async function checkGeminiCLIInstalled(): Promise<boolean> {
  const lookupCmd = process.platform === "win32" ? "where" : "which";
  try {
    execSync(`${lookupCmd} gemini`, { stdio: "ignore" });
    return true;
  } catch {
    try {
      execSync("npm list -g @google/gemini-cli", { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  }
}

async function installGeminiCLI(): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    log.info("Installing Gemini CLI...");
    const child = spawn("npm", ["install", "-g", "@google/gemini-cli"], { stdio: "inherit" });
    child.on("close", (code) => {
      if (code === 0) {
        log.success("Gemini CLI installed successfully!");
        resolve();
      } else {
        reject(new Error(`Gemini CLI installation failed with code ${code}`));
      }
    });
    child.on("error", reject);
  });
}

async function openInEditor(targetDir: string, editor: CodeEditor) {
  return new Promise<void>((resolve) => {
    try {
      log.info(`Opening in ${editor.name}...`);
      const child = spawn(editor.command, [targetDir, ...editor.args], {
        stdio: "ignore",
        detached: true
      });

      child.on("spawn", () => {
        log.success(`Project opened in ${editor.name}!`);
        child.unref();
        resolve();
      });

      child.on("error", () => {
        log.warn(`Could not open ${editor.name} automatically. Open the project folder manually.`);
        resolve();
      });
    } catch {
      log.warn(`Could not open ${editor.name} automatically. Open the project folder manually.`);
      resolve();
    }
  });
}
