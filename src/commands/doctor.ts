import { execSync } from "child_process";
import { createRequire } from "module";
import nodeFs from "fs/promises";
import os from "os";
import path from "path";
import semver from "semver";
import * as log from "../core/log.js";
import * as fs from "../core/fs.js";
import { getTemplatesDir, discoverTemplates } from "../core/templates.js";

export interface DoctorOptions {
  buildCheck?: boolean;
  template?: string;
}

export async function doctorCommand(options: DoctorOptions = {}) {
  if (options.buildCheck) {
    await runBuildCheck(options.template);
    return;
  }

  log.title("🔍 System Check");
  log.nl();
  
  let hasIssues = false;
  
  // Check Node.js version
  log.info("Node.js version:");
  try {
    const nodeVersion = process.version;
    log.step(`Found: ${nodeVersion}`);
    
    if (semver.gte(nodeVersion, "18.17.0")) {
      log.success("Node.js version is compatible");
    } else {
      log.error("Node.js version is too old. Requires >=18.17.0");
      hasIssues = true;
    }
  } catch {
    log.error("Failed to check Node.js version");
    hasIssues = true;
  }
  
  log.nl();
  
  // Check git availability
  log.info("Git availability:");
  try {
    const gitVersion = execSync("git --version", { encoding: "utf8", stdio: "pipe" });
    log.step(`Found: ${gitVersion.trim()}`);
    log.success("Git is available");
  } catch {
    log.warn("Git is not available. Post-create hooks may fail.");
    log.step("Install git: https://git-scm.com/downloads");
  }
  
  log.nl();
  
  // Check templates directory
  log.info("Templates directory:");
  const templatesDir = getTemplatesDir();
  log.step(`Path: ${templatesDir}`);
  
  if (await fs.pathExists(templatesDir)) {
    if (await fs.isDirectory(templatesDir)) {
      log.success("Templates directory exists and is readable");
      
      // List available templates
      try {
        const { discoverTemplates } = await import("../core/templates.js");
        const templates = await discoverTemplates();
        
        if (templates.length > 0) {
          log.step(`Found ${templates.length} template(s):`);
          for (const template of templates) {
            log.step(`  - ${template.id} (${template.displayName})`);
          }
        } else {
          log.warn("No templates found in templates directory");
          hasIssues = true;
        }
      } catch {
        log.error("Failed to scan templates");
        hasIssues = true;
      }
    } else {
      log.error("Templates path exists but is not a directory");
      hasIssues = true;
    }
  } else {
    log.error("Templates directory not found");
    hasIssues = true;
  }
  
  log.nl();
  
  // Check write permissions to current directory
  log.info("Write permissions:");
  const currentDir = process.cwd();
  log.step(`Testing write access to: ${currentDir}`);
  
  if (await fs.canWriteToDir(currentDir)) {
    log.success("Can write to current directory");
  } else {
    log.error("Cannot write to current directory");
    hasIssues = true;
  }
  
  log.nl();
  
  // Check package managers
  log.info("Package managers:");
  
  const packageManagers = [
    { name: "npm", command: "npm --version" },
    { name: "yarn", command: "yarn --version" },
    { name: "pnpm", command: "pnpm --version" },
  ];
  
  let hasPackageManager = false;
  
  for (const pm of packageManagers) {
    try {
      const version = execSync(pm.command, { encoding: "utf8", stdio: "pipe" });
      log.step(`${pm.name}: ${version.trim()}`);
      hasPackageManager = true;
    } catch {
      log.step(`${pm.name}: not available`);
    }
  }
  
  if (hasPackageManager) {
    log.success("At least one package manager is available");
  } else {
    log.error("No package manager found. Install npm, yarn, or pnpm.");
    hasIssues = true;
  }
  
  log.nl();
  
  // Summary
  if (hasIssues) {
    log.error("⚠ Issues found. Please resolve them before using create-projex.");
    process.exit(1);
  } else {
    log.success("✅ All checks passed! create-projex is ready to use.");
  }
}

/**
 * Scaffold each template (or one, via --template) into a throwaway temp
 * directory with -y and run `npm install && npm run build` against the
 * result. This is what would have caught every "template doesn't actually
 * build" bug in this project's history — run it in CI on every push.
 */
async function runBuildCheck(templateId?: string) {
  const require = createRequire(import.meta.url);
  const cliEntry = require.resolve("../index.js");

  const templates = await discoverTemplates();
  const targets = templateId ? templates.filter(t => t.id === templateId) : templates;

  if (targets.length === 0) {
    log.error(templateId ? `Template not found: ${templateId}` : "No templates found");
    process.exit(1);
  }

  log.title("🔨 Template Build Check");
  log.nl();

  const results: { id: string; ok: boolean }[] = [];

  for (const template of targets) {
    const tmpRoot = await nodeFs.mkdtemp(path.join(os.tmpdir(), "create-projex-doctor-"));
    const projectDir = path.join(tmpRoot, template.id);
    log.info(`Checking ${template.id}...`);

    try {
      execSync(
        `node "${cliEntry}" -t ${template.id} -n ${template.id} -d "${projectDir}" -y --non-interactive`,
        { stdio: "pipe" }
      );
      execSync("npm install", { cwd: projectDir, stdio: "pipe" });
      execSync("npm run build", { cwd: projectDir, stdio: "pipe" });
      results.push({ id: template.id, ok: true });
      log.success(`  ✓ ${template.id} builds cleanly`);
    } catch (error) {
      results.push({ id: template.id, ok: false });
      log.error(`  ✗ ${template.id} failed`);
      const output = error instanceof Error && "stdout" in error
        ? String((error as { stdout?: Buffer }).stdout ?? "") + String((error as { stderr?: Buffer }).stderr ?? "")
        : String(error);
      log.step(output.split("\n").slice(-15).join("\n"));
    } finally {
      await nodeFs.rm(tmpRoot, { recursive: true, force: true });
    }
  }

  log.nl();
  const failed = results.filter(r => !r.ok);
  if (failed.length > 0) {
    log.error(`${failed.length}/${results.length} template(s) failed to build: ${failed.map(f => f.id).join(", ")}`);
    process.exit(1);
  } else {
    log.success(`✅ All ${results.length} template(s) build cleanly.`);
  }
}
