#!/usr/bin/env node

import { createRequire } from "module";
import { Command } from "commander";
import { setDebug } from "./core/log.js";
import { initCommand } from "./commands/init.js";
import { templatesCommand } from "./commands/templates.js";
import { doctorCommand } from "./commands/doctor.js";

const require = createRequire(import.meta.url);
const pkg = require("../package.json") as { version: string };

const program = new Command();

program
  .name("create-projex")
  .description("A CLI tool to scaffold projects from local templates")
  .version(pkg.version)
  .option("--debug", "Enable debug logging")
  .hook("preAction", (thisCommand) => {
    const opts = thisCommand.opts();
    if (opts.debug) {
      setDebug(true);
    }
  });

// Default command - init
program
  .argument("[project-name]", "Name of the project to create")
  .option("-t, --template <id>", "Template ID to use")
  .option("-n, --name <name>", "Project name")
  .option("-d, --dir <path>", "Output directory")
  .option("-y, --yes", "Skip all prompts and use defaults")
  .option("--non-interactive", "Fail if any required input is missing")
  .option("--pm <npm|yarn|pnpm|bun>", "Package manager to use (npm, yarn, pnpm, bun)")
  .option("--dry-run", "Preview files that would be created without writing anything")
  .option("--router <yes|no>", "Include React Router")
  .option("--tailwind <yes|no>", "Include Tailwind CSS")
  .option("--testing <yes|no>", "Include testing setup")
  .option("--deploy <none|vercel|netlify|cloudflare>", "Deployment target")
  .option("--fullName <name>", "Your full name")
  .option("--title <title>", "Your professional title")
  .option("--email <email>", "Your email address")
  .option("--github <username>", "GitHub username")
  .option("--linkedin <username>", "LinkedIn username")
  .option("--darkMode <yes|no>", "Include dark mode toggle")
  .option("--blog <yes|no>", "Include blog section")
  .option("--animations <yes|no>", "Include scroll animations")
  .option("--analytics <yes|no>", "Include Google Analytics")
  .option("--list", "List available templates")
  .option("--info <id>", "Show template information")
  .option("--open-vscode", "Open the created project in VS Code")
  .option(
    "--var <key=value>",
    "Set any template-specific variable (repeatable, e.g. --var database=postgres --var auth=github)",
    (val: string, prev: string[]) => [...prev, val],
    [] as string[]
  )
  .action(async (projectName, options) => {
    await initCommand(projectName, options);
  });

// Templates command — templatesCommand is already a fully-formed "templates"
// command with its own list/info subcommands; add it directly instead of
// nesting it inside another command also named "templates" (which produced
// the unusable "create-projex templates templates list").
templatesCommand.description("Manage templates");
program.addCommand(templatesCommand);

// Doctor command
program
  .command("doctor")
  .description("Check system requirements and setup")
  .option("--build-check", "Scaffold every template (or one, via --only) and verify it builds")
  .option("--only <id>", "Limit --build-check to a single template")
  .action(async (options) => {
    await doctorCommand({ buildCheck: options.buildCheck, template: options.only });
  });

program.parse();
