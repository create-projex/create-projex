export interface TemplateVariable {
  name: string;
  prompt?: string;
  type?: "text" | "choice";
  choices?: string[];
  default?: string;
  pattern?: string;
  when?: string;
}

export interface TemplateManifest {
  id: string;
  displayName: string;
  version: string;
  description?: string;
  hint?: string;
  vars: TemplateVariable[];
  defaultConditionals?: Record<string, boolean>;
  postCreate?: {
    safe?: string[];
    packageManager?: "npm" | "yarn" | "pnpm" | "bun";
  };
  requires?: {
    node?: string;
  };
}

export interface TemplateCatalog {
  id: string;
  displayName: string;
  version: string;
  path: string;
  manifest: TemplateManifest;
}

export interface Hook {
  run?: string;
  text?: string;
  when?: string;
}

export interface HooksConfig {
  install?: Hook[];
  git?: Hook[];
  notes?: Hook[];
  deploy?: Hook[];
}

export type PackageManager = "npm" | "yarn" | "pnpm" | "bun";

export interface InitOptions {
  template?: string;
  name?: string;
  dir?: string;
  yes?: boolean;
  nonInteractive?: boolean;
  pm?: PackageManager;
  dryRun?: boolean;
  router?: string;
  tailwind?: string;
  testing?: string;
  deploy?: string;
  fullName?: string;
  title?: string;
  email?: string;
  github?: string;
  linkedin?: string;
  darkMode?: string;
  blog?: string;
  animations?: string;
  analytics?: string;
  list?: boolean;
  info?: string;
  debug?: boolean;
  openVscode?: boolean;
  var?: string[];
  // new template vars
  appName?: string;
  tagline?: string;
  companyName?: string;
  productName?: string;
  contactEmail?: string;
  apiName?: string;
  description?: string;
  extensionName?: string;
  platform?: string;
  database?: string;
  auth?: string;
  newsletter?: string;
  comments?: string;
  primaryColor?: string;
}

export interface VariableContext {
  [key: string]: string | boolean;
}

export interface ConditionalContext {
  [key: string]: boolean | string | undefined;
}

export interface UserConfig {
  packageManager?: PackageManager;
  github?: string;
  linkedin?: string;
  email?: string;
  fullName?: string;
  defaultEditor?: string;
}
