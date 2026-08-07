import fs from "fs/promises";
import path from "path";
import os from "os";
import type { UserConfig } from "../types.js";
import * as log from "./log.js";

const CONFIG_FILE = ".projexrc";

export async function loadUserConfig(): Promise<UserConfig> {
  const configPath = path.join(os.homedir(), CONFIG_FILE);

  try {
    const content = await fs.readFile(configPath, "utf8");
    const parsed = JSON.parse(content);
    return parsed as UserConfig;
  } catch (error: unknown) {
    // File not found is expected — anything else (malformed JSON, permission
    // errors) means the user's configured defaults were silently dropped, so
    // warn visibly instead of hiding it behind --debug.
    if ((error as { code?: string }).code !== "ENOENT") {
      log.warn(`⚠️  Ignored ~/${CONFIG_FILE}: ${error instanceof Error ? error.message : error}`);
    }
    return {};
  }
}
