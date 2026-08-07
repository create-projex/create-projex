# 🚀 create-projex

> **A blazing-fast CLI tool to scaffold modern web projects with guided setup and AI assistance.**

[![npm version](https://img.shields.io/npm/v/create-projex.svg)](https://www.npmjs.com/package/create-projex)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18.17.0-green.svg)](https://nodejs.org/)

## ✨ Features

- ⚡ **Lightning Fast** - Local templates for instant scaffolding  
- 🧠 **Smart Prompts** - Guided setup with intelligent defaults
- 🎨 **Variable Templating** - Dynamic file and content generation with `#if`/`else` conditionals
- 🚀 **Deploy Ready** - Vercel, Netlify, Cloudflare Pages, Railway, Fly, Render support
- 📦 **Any Package Manager** - npm, yarn, pnpm, or bun via `--pm`
- 🤖 **AI Integration** - Built-in Gemini CLI support
- 🔍 **Dry Run Mode** - Preview generated files with `--dry-run` before writing anything
- ⚙️ **User Config** - Store personal defaults in `~/.projexrc` so you never retype them

## 🔒 Security & Reliability

All 7 templates are verified to build cleanly on every release via `create-projex doctor --build-check` (also run in CI). PostCreate hooks (git init/commit, install, etc.) are executed as argv-based subprocesses rather than through a shell, closing a command-injection path that unsanitized template variables could otherwise reach.

## 🎯 Quick Start

```bash
# Create a new project (interactive mode)
npm create projex@latest

# Non-interactive mode
npm create projex@latest -- \
  --template portfolio-react \
  --name my-portfolio \
  --fullName "John Doe" \
  --deploy vercel \
  --yes
```

## 📚 Available Templates

### 🎨 **portfolio-react**
*Professional portfolio website*
- ⚛️ React 18 + TypeScript + Vite
- 🎨 Tailwind CSS with responsive design
- 🌙 Dark/Light mode toggle
- 📝 Optional blog section
- 🎬 Scroll animations
- 📊 Google Analytics integration

### 🚀 **landing-page**  
*Modern product landing page*
- ⚛️ React 18 + TypeScript + Vite
- 🎨 Customizable brand colors
- 📧 Newsletter signup integration
- 🎬 Smooth scroll animations
- 📱 Fully responsive design

### 📝 **personal-blog**
*Content-focused blog with MDX*
- 🚀 Astro + MDX for optimal performance  
- 🏷️ Tag system and pagination
- 🌙 Dark mode support
- 💬 Comments system (Giscus/Disqus)
- 📡 RSS feed generation
- 🎯 SEO optimized

### 🏢 **nextjs-saas**
*Full-stack SaaS starter*
- ▲ Next.js 15 + Tailwind CSS + Shadcn UI
- 🗄️ Prisma ORM (SQLite or PostgreSQL)
- 🔐 Auth.js v5 (GitHub, Google, or email)
- 🛡️ Middleware-based route protection
- 📊 Protected dashboard route out of the box

### 🔌 **api-express**
*Production-ready REST API*
- 🚂 Express 5 + TypeScript, ESM, strict mode
- ✅ Zod request validation middleware
- 🪖 Helmet + CORS security defaults
- 🧪 Vitest tests with a health-check route
- 🗄️ Optional Postgres, SQLite, or MongoDB wiring

### 🧩 **chrome-extension**
*Manifest V3 browser extension*
- ⚛️ React popup + options page
- 🛠️ Background service worker + content script
- 🔀 Configurable Chrome permissions (activeTab, storage, tabs, all)
- ⚡ Vite multi-entry build
- 🧷 Chrome types included

### 🖥️ **electron-app**
*Cross-platform desktop app*
- ⚡ Electron 32 + React 18 + TypeScript
- 🔒 Context-isolated main/preload/renderer split
- 🔥 electron-vite hot reload in development
- 📦 electron-builder packaging
- 🎯 Target mac, windows, linux, or all

## 📖 CLI Reference

```bash
# Create new project (interactive)
create-projex

# List available templates
create-projex templates list

# Show a template's variables and options
create-projex templates info <template-id>

# System health check
create-projex doctor

# Scaffold every template and verify it builds (used in CI)
create-projex doctor --build-check [--only <template-id>]
```

### Command Line Options

| Option | Description |
|--------|-------------|
| `-t, --template <id>` | Template to use |
| `-n, --name <name>` | Project name |
| `-d, --dir <path>` | Output directory |
| `-y, --yes` | Skip all prompts and use defaults |
| `--non-interactive` | Fail if any required input is missing |
| `--pm <npm\|yarn\|pnpm\|bun>` | Package manager to use |
| `--dry-run` | Preview files that would be created without writing anything |
| `--router <yes\|no>` | Include React Router |
| `--tailwind <yes\|no>` | Include Tailwind CSS |
| `--testing <yes\|no>` | Include testing setup |
| `--deploy <none\|vercel\|netlify\|cloudflare>` | Deployment target |
| `--fullName <name>` | Your full name |
| `--title <title>` | Your professional title |
| `--email <email>` | Your email address |
| `--github <username>` | GitHub username |
| `--linkedin <username>` | LinkedIn username |
| `--darkMode <yes\|no>` | Include dark mode toggle |
| `--blog <yes\|no>` | Include blog section |
| `--animations <yes\|no>` | Include scroll animations |
| `--analytics <yes\|no>` | Include Google Analytics |
| `--list` | List available templates |
| `--info <id>` | Show template information |
| `--open-vscode` | Open the created project in VS Code once it's ready |
| `--var <key=value>` | Set any template-specific variable not covered above (repeatable, e.g. `--var database=postgres --var auth=github`) |
| `--debug` | Enable verbose debug logging |

### Template Variables

Every template ships its own set of variables beyond the named flags above (database choice, auth provider, permissions, target platform, etc.):

- Run `create-projex templates info <template-id>` to see the full list of variables, their types, choices, and defaults for a given template.
- Any variable can be set non-interactively with the generic `--var key=value` flag (repeatable), even if it doesn't have its own named CLI flag.
- Create `~/.projexrc` to store personal defaults (`fullName`, `email`, `github`, `linkedin`, `packageManager`) so you never have to retype them:

  ```json
  {
    "fullName": "Jane Doe",
    "email": "jane@example.com",
    "github": "janedoe",
    "linkedin": "janedoe",
    "packageManager": "pnpm"
  }
  ```

## 💡 Usage Examples

```bash
# Portfolio website
npm create projex@latest -- \
  --template portfolio-react \
  --name my-portfolio \
  --fullName "John Doe" \
  --title "Developer" \
  --deploy vercel --yes

# Landing page
npm create projex@latest -- \
  --template landing-page \
  --name awesome-product \
  --companyName "Startup Inc" \
  --deploy netlify --yes

# Personal blog
npm create projex@latest -- \
  --template personal-blog \
  --name my-blog \
  --authorName "Jane Doe" \
  --deploy cloudflare --yes

# Next.js SaaS starter
npm create projex@latest -- \
  --template nextjs-saas \
  --name my-saas-app \
  --var database=postgres --var auth=github \
  --deploy vercel --yes

# Express REST API
npm create projex@latest -- \
  --template api-express \
  --name my-api \
  --var database=postgres \
  --yes
```

## 🤖 AI Integration

Built-in support for [Gemini CLI](https://github.com/google-gemini/gemini-cli):

```bash
npx https://github.com/google-gemini/gemini-cli
```

Perfect for generating custom components, sample data, and project customization.

## 🔧 Development

```bash
# Install dependencies
npm install

# Development mode (watch + rebuild)
npm run dev

# Build for production
npm run build

# Test locally
node dist/index.js --list
```

## 📋 Requirements

- **Node.js** ≥18.17.0
- **npm** ≥8.0.0
- **Git** (optional)

## 🤝 Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

## 📄 License

MIT © [Dhruv Chheda](https://github.com/chhedadhruv)

---

<div align="center">

**Built with ❤️ for the developer community**

[🐛 Report Bug](https://github.com/create-projex/create-projex/issues) • [✨ Request Feature](https://github.com/create-projex/create-projex/issues) • [💬 Discussions](https://github.com/create-projex/create-projex/discussions)

</div>