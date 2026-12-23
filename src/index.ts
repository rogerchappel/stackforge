#!/usr/bin/env node
import { Command, InvalidArgumentError } from 'commander';
import { spawn } from 'node:child_process';
import { constants as fsConstants } from 'node:fs';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTemplateKey, listTemplates, type TemplateKey } from './templates.js';

const program = new Command();
const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

type TemplateFile = {
  source?: string;
  destination: string;
  content?: string;
  render?: boolean;
};

type TemplateScaffold = {
  key: TemplateKey;
  files: TemplateFile[];
};

type InitOptions = {
  dryRun?: boolean;
  force?: boolean;
  prd?: string;
  tasks?: string;
  taskbrief?: boolean;
  taskbriefWorkspace?: string;
  var?: string[];
  githubCreate?: boolean;
  githubExecute?: boolean;
  githubVisibility?: GithubVisibility;
};

type GithubVisibility = 'public' | 'private';

type GithubPlan = {
  requested: boolean;
  mode: 'noop' | 'dry-run' | 'execute';
  visibility: GithubVisibility;
  repository: string;
  command: string[];
  publish: GitPublishPlan;
};

type GitPublishPlan = {
  mode: 'noop' | 'dry-run' | 'execute';
  remote: string;
  commands: string[][];
};

type WritePlanItem = {
  source: string;
  destination: string;
  existed: boolean;
  bytes: number;
};

type TaskbriefPlan = {
  requested: boolean;
  mode: 'noop' | 'dry-run' | 'execute';
  workspace?: string;
  input: string;
  output: string;
  command: string[];
};

const templateScaffolds: Record<TemplateKey, TemplateScaffold> = {
  'agent-skill': {
    key: 'agent-skill',
    files: [
      { source: 'templates/agent-skill/SKILL.md', destination: 'SKILL.md' },
      { source: 'templates/agent-skill/README.md', destination: 'README.md' },
      { source: 'templates/agent-skill/scripts/example.py', destination: 'scripts/example.py' },
      { source: 'templates/agent-skill/scripts/validate.sh', destination: 'scripts/validate.sh' },
      { source: 'templates/agent-skill/tests/test_example.py', destination: 'tests/test_example.py' },
      { source: 'templates/agent-skill/ci.yml', destination: '.github/workflows/ci.yml' },
      { source: 'templates/github/pull_request_template.md', destination: '.github/pull_request_template.md' },
      { source: 'templates/contributors/CONTRIBUTING.template.md', destination: 'CONTRIBUTING.md' },
      { source: 'templates/contributors/CODE_OF_CONDUCT.template.md', destination: 'CODE_OF_CONDUCT.md' },
      { source: 'templates/license/LICENSE.MIT.template', destination: 'LICENSE' },
      { source: 'templates/security/SECURITY.template.md', destination: 'SECURITY.md' },
      { source: 'templates/release/CHANGELOG.template.md', destination: 'CHANGELOG.md' },
      { source: 'templates/release/ROADMAP.template.md', destination: 'ROADMAP.md' },
      { source: 'templates/agents/AGENTS.template.md', destination: 'AGENTS.md' },
      { destination: '.gitignore', content: '__pycache__/\n.DS_Store\n' }
    ]
  },
  'next-app': {
    key: 'next-app',
    files: [
      { source: 'templates/readme/README.template.md', destination: 'README.md' },
      { source: 'templates/contributors/CONTRIBUTING.template.md', destination: 'CONTRIBUTING.md' },
      { source: 'templates/security/SECURITY.template.md', destination: 'SECURITY.md' },
      { source: 'templates/github/pull_request_template.md', destination: '.github/pull_request_template.md' },
      { source: 'templates/agents/AGENTS.template.md', destination: 'AGENTS.md' },
      { source: 'templates/repo-docs/README.md', destination: 'docs/README.md' },
      { source: 'templates/repo-validate/validate.sh', destination: 'scripts/validate.sh' },
      { destination: 'package.json', content: nextPackageJsonTemplate() },
      { source: 'templates/next-app/package-lock.json', destination: 'package-lock.json', render: true },
      { destination: '.gitignore', content: nextGitignoreTemplate() },
      { destination: 'next-env.d.ts', content: nextEnvironmentDeclarationTemplate() },
      { destination: 'tsconfig.json', content: nextTypeScriptConfigTemplate() },
      { destination: 'eslint.config.mjs', content: nextEslintConfigTemplate() },
      { destination: 'src/app/page.tsx', content: "export default function Home() {\n  return <main>{{PROJECT_NAME}}</main>;\n}\n" },
      { destination: 'src/app/layout.tsx', content: "export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang=\"en\">\n      <body>{children}</body>\n    </html>\n  );\n}\n" }
    ]
  },
  'oss-cli': {
    key: 'oss-cli',
    files: [
      { source: 'templates/readme/README.template.md', destination: 'README.md' },
      { source: 'templates/npm-package/package.json', destination: 'package.json' },
      { source: 'templates/contributors/CONTRIBUTING.template.md', destination: 'CONTRIBUTING.md' },
      { source: 'templates/contributors/CODE_OF_CONDUCT.template.md', destination: 'CODE_OF_CONDUCT.md' },
      { source: 'templates/license/LICENSE.MIT.template', destination: 'LICENSE' },
      { source: 'templates/security/SECURITY.template.md', destination: 'SECURITY.md' },
      { source: 'templates/release/CHANGELOG.template.md', destination: 'CHANGELOG.md' },
      { source: 'templates/release/ROADMAP.template.md', destination: 'ROADMAP.md' },
      { source: 'templates/release/releasebox.config.json.template', destination: 'releasebox.config.json' },
      { source: 'templates/github/pull_request_template.md', destination: '.github/pull_request_template.md' },
      { source: 'templates/github/dependabot.yml', destination: '.github/dependabot.yml' },
      { source: 'templates/github/workflows/ci.yml', destination: '.github/workflows/ci.yml' },
      { source: 'templates/github/workflows/release-dry-run.yml', destination: '.github/workflows/release-dry-run.yml' },
      { source: 'templates/github/workflows/release.yml', destination: '.github/workflows/release.yml' },
      { source: 'templates/agents/AGENTS.template.md', destination: 'AGENTS.md' },
      { source: 'templates/repo-docs/README.md', destination: 'docs/README.md' },
      { source: 'templates/repo-validate/validate.sh', destination: 'scripts/validate.sh' }
    ]
  },
  'python-api': {
    key: 'python-api',
    files: [
      { source: 'templates/readme/README.template.md', destination: 'README.md' },
      { source: 'templates/contributors/CONTRIBUTING.template.md', destination: 'CONTRIBUTING.md' },
      { source: 'templates/security/SECURITY.template.md', destination: 'SECURITY.md' },
      { source: 'templates/github/pull_request_template.md', destination: '.github/pull_request_template.md' },
      { source: 'templates/agents/AGENTS.template.md', destination: 'AGENTS.md' },
      { source: 'templates/repo-docs/README.md', destination: 'docs/README.md' },
      { source: 'templates/repo-validate/validate.sh', destination: 'scripts/validate.sh' },
      { destination: 'pyproject.toml', content: pythonProjectTemplate() },
      { destination: 'src/{{PACKAGE_MODULE}}/__init__.py', content: "__all__ = ['__version__']\n__version__ = '0.1.0'\n" },
      { destination: 'src/{{PACKAGE_MODULE}}/main.py', content: "from fastapi import FastAPI\n\napp = FastAPI(title=\"{{PROJECT_NAME}}\")\n\n\n@app.get('/health')\ndef health() -> dict[str, str]:\n    return {'status': 'ok'}\n" }
    ]
  }
};

program
  .name('stackforge')
  .alias('sf')
  .description('Agent-friendly software project scaffolding CLI.')
  .version('0.1.0');

program
  .command('templates')
  .description('List available templates.')
  .action(() => {
    console.log(JSON.stringify({ templates: listTemplates() }, null, 2));
  });

program
  .command('init')
  .description('Create a new project from a StackForge template.')
  .argument('<template>', 'Template key, e.g. oss-cli, agent-skill, next-app, python-api', parseTemplateKey)
  .argument('[name]', 'Project directory/name')
  .option('--dry-run', 'Print planned actions without writing files')
  .option('-f, --force', 'Overwrite existing files')
  .option('--prd <path>', 'Copy a local PRD markdown file into docs/PRD.md')
  .option('--tasks <path>', 'Copy a local tasks markdown file into docs/TASKS.md')
  .option('--taskbrief', 'Generate docs/TASKS.md from docs/PRD.md with taskbrief after scaffold files are written')
  .option('--taskbrief-workspace <path>', 'Pass an explicit workspace path through to taskbrief when using --taskbrief')
  .option('--var <KEY=VALUE>', 'Template variable override. Can be repeated.', collectVars, [])
  .option('--github-create', 'Plan a GitHub repository creation with gh. Defaults to dry-run; add --github-execute to run it')
  .option('--github-execute', 'Execute the planned gh repo create command. Requires --github-create and cannot be combined with --dry-run')
  .option('--github-visibility <public|private>', 'GitHub repository visibility for --github-create', parseGithubVisibility, 'private')
  .action(async (template: TemplateKey, name: string | undefined, options: InitOptions) => {
    try {
      const projectName = name ?? template;
      const projectRoot = path.resolve(process.cwd(), projectName);
      const variables = buildVariables(projectName, options.var ?? []);

      if (options.taskbrief && !options.prd) {
        console.error(JSON.stringify({
          ok: false,
          error: '--taskbrief requires --prd so StackForge has a PRD to convert into docs/TASKS.md.'
        }, null, 2));
        process.exitCode = 1;
        return;
      }

      if (options.taskbrief && options.tasks) {
        console.error(JSON.stringify({
          ok: false,
          error: '--taskbrief cannot be combined with --tasks because both target docs/TASKS.md. Choose one source of tasks.'
        }, null, 2));
        process.exitCode = 1;
        return;
      }

      const projectRootExisted = await pathExists(projectRoot);
      const plan = await buildWritePlan(templateScaffolds[template], projectRoot, variables, options);
      const existing = plan.filter((item) => item.existed);
      const githubPlan = buildGithubPlan(projectRoot, variables, options);
      const taskbriefPlan = buildTaskbriefPlan(projectRoot, options);

      if (options.githubExecute && !options.githubCreate) {
        console.error(JSON.stringify({
          ok: false,
          error: '--github-execute requires --github-create so repository creation is always explicit.'
        }, null, 2));
        process.exitCode = 1;
        return;
      }

      if (options.githubExecute && options.dryRun) {
        console.error(JSON.stringify({
          ok: false,
          error: '--github-execute cannot be combined with --dry-run. Run once without --github-execute to review the gh command first.'
        }, null, 2));
        process.exitCode = 1;
        return;
      }

      if (existing.length > 0 && !options.force && !options.dryRun) {
        console.error(JSON.stringify({
          ok: false,
          error: 'Refusing to overwrite existing files. Re-run with --force to overwrite.',
          files: existing.map((item) => path.relative(process.cwd(), item.destination))
        }, null, 2));
        process.exitCode = 1;
        return;
      }

      if (githubPlan.mode === 'execute' && projectRootExisted) {
        console.error(JSON.stringify({
          ok: false,
          error: 'Refusing to initialize and push git history for an existing project directory. Choose a fresh project name for --github-execute so StackForge only publishes a newly generated scaffold.'
        }, null, 2));
        process.exitCode = 1;
        return;
      }

      if (!options.dryRun) {
        for (const item of plan) {
          await mkdir(path.dirname(item.destination), { recursive: true });
          await writeFile(item.destination, item.source, 'utf8');
        }

        if (taskbriefPlan.mode === 'execute') {
          await runTaskbrief(taskbriefPlan.command);
        }

        if (githubPlan.mode === 'execute') {
          await runGithubCreate(githubPlan.command);
          await runGitPublish(githubPlan.publish.commands);
        }
      }

      console.log(JSON.stringify({
        ok: true,
        command: 'init',
        template,
        projectName,
        projectRoot,
        mode: options.dryRun ? 'dry-run' : 'write',
        force: Boolean(options.force),
        taskbrief: taskbriefPlan,
        github: githubPlan,
        files: plan.map((item) => ({
          path: path.relative(process.cwd(), item.destination),
          existed: item.existed,
          bytes: item.bytes
        }))
      }, null, 2));
    } catch (error) {
      console.error(JSON.stringify({
        ok: false,
        error: error instanceof Error ? error.message : 'Unknown init error'
      }, null, 2));
      process.exitCode = 1;
    }
  });

await program.parseAsync(process.argv);

function parseTemplateKey(value: string): TemplateKey {
  if (isTemplateKey(value)) {
    return value;
  }

  throw new InvalidArgumentError(`Unknown template "${value}". Run stackforge templates to list available templates.`);
}

function collectVars(value: string, previous: string[]): string[] {
  return [...previous, value];
}

function parseGithubVisibility(value: string): GithubVisibility {
  if (value === 'public' || value === 'private') {
    return value;
  }

  throw new InvalidArgumentError(`Invalid GitHub visibility "${value}". Use "public" or "private".`);
}

function buildVariables(projectName: string, overrides: string[]): Record<string, string> {
  const packageSlug = slugify(projectName);
  const packageModule = packageSlug.replaceAll('-', '_').replace(/^(?=\d)/, '_');
  const values: Record<string, string> = {
    PROJECT_NAME: projectName,
    PACKAGE_NAME: packageSlug,
    PACKAGE_MODULE: packageModule,
    PACKAGE_DESCRIPTION: `${projectName} generated by StackForge.`,
    PROJECT_DESCRIPTION: `${projectName} generated by StackForge.`,
    AUTHOR_NAME: 'StackForge User',
    GITHUB_OWNER: 'rogerchappel',
    GITHUB_REPO: packageSlug,
    INSTALL_COMMAND: 'pnpm install',
    USAGE_COMMAND: 'pnpm dev',
    PRIMARY_VERIFICATION_COMMAND: 'bash scripts/validate.sh',
    YEAR: String(new Date().getFullYear()),
    LICENSE: 'MIT',
    VULNERABILITY_REPORTING_INSTRUCTIONS: 'Ask maintainers for the private security reporting path before sharing details.',
    RESPONSE_EXPECTATIONS: 'Maintainers review good-faith reports as capacity allows.',
    IN_SCOPE_SECURITY_ITEM_1: `Vulnerabilities in ${projectName}.`,
    IN_SCOPE_SECURITY_ITEM_2: 'Insecure default configuration shipped by this project.',
    IN_SCOPE_SECURITY_ITEM_3: 'CI, release, or dependency guidance maintained by this project.',
    DISCLOSURE_POLICY: 'Coordinate disclosure with maintainers before publishing vulnerability details.'
  };

  for (const override of overrides) {
    const index = override.indexOf('=');
    if (index <= 0) {
      throw new InvalidArgumentError(`Invalid --var "${override}". Use KEY=VALUE.`);
    }
    values[override.slice(0, index)] = override.slice(index + 1);
  }

  return values;
}

async function buildWritePlan(
  template: TemplateScaffold,
  projectRoot: string,
  variables: Record<string, string>,
  options: InitOptions
): Promise<WritePlanItem[]> {
  const items: WritePlanItem[] = [];
  const files = [...template.files, ...await buildLocalInputFiles(options)];

  for (const file of files) {
    const rawContent = file.content ?? await readFile(path.join(sourceRoot, file.source ?? ''), 'utf8');
    const renderedContent = file.render === false ? rawContent : render(rawContent, variables);
    const renderedDestination = render(file.destination, variables);
    const destination = path.join(projectRoot, renderedDestination);

    items.push({
      source: renderedContent,
      destination,
      existed: await pathExists(destination),
      bytes: Buffer.byteLength(renderedContent, 'utf8')
    });
  }

  return items;
}

async function buildLocalInputFiles(options: InitOptions): Promise<TemplateFile[]> {
  const files: TemplateFile[] = [];

  if (options.prd) {
    files.push({
      destination: 'docs/PRD.md',
      content: await readLocalInputFile(options.prd, 'PRD'),
      render: false
    });
  }

  if (options.tasks) {
    files.push({
      destination: 'docs/TASKS.md',
      content: await readLocalInputFile(options.tasks, 'tasks'),
      render: false
    });
  }

  return files;
}

async function readLocalInputFile(inputPath: string, label: string): Promise<string> {
  const resolvedPath = path.resolve(process.cwd(), inputPath);

  try {
    return await readFile(resolvedPath, 'utf8');
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown file read error';
    throw new Error(`Unable to read ${label} input file at ${resolvedPath}: ${detail}`);
  }
}

function render(content: string, variables: Record<string, string>): string {
  return content.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_match, key: string) => variables[key] ?? '');
}

function buildTaskbriefPlan(projectRoot: string, options: InitOptions): TaskbriefPlan {
  const input = path.join(projectRoot, 'docs/PRD.md');
  const output = path.join(projectRoot, 'docs/TASKS.md');
  const workspace = options.taskbriefWorkspace ? path.resolve(process.cwd(), options.taskbriefWorkspace) : undefined;
  const command = [
    'taskbrief',
    'parse',
    input,
    '--format',
    'markdown',
    '--output',
    output
  ];

  if (workspace) {
    command.push('--workspace', workspace);
  }

  return {
    requested: Boolean(options.taskbrief),
    mode: options.taskbrief ? (options.dryRun ? 'dry-run' : 'execute') : 'noop',
    workspace,
    input,
    output,
    command
  };
}

function buildGithubPlan(projectRoot: string, variables: Record<string, string>, options: InitOptions): GithubPlan {
  const visibility = options.githubVisibility ?? 'private';
  const repository = `${variables.GITHUB_OWNER}/${variables.GITHUB_REPO}`;
  const mode = options.githubCreate ? (options.githubExecute ? 'execute' : 'dry-run') : 'noop';
  const command = [
    'gh',
    'repo',
    'create',
    repository,
    `--${visibility}`,
    '--description',
    variables.PROJECT_DESCRIPTION
  ];
  const remote = `git@github.com:${repository}.git`;
  const publishCommands = [
    ['git', '-C', projectRoot, 'init', '-b', 'main'],
    ['git', '-C', projectRoot, 'add', '.'],
    ['git', '-C', projectRoot, '-c', 'user.name=StackForge', '-c', 'user.email=stackforge@example.invalid', 'commit', '-m', 'Initial StackForge scaffold'],
    ['git', '-C', projectRoot, 'remote', 'add', 'origin', remote],
    ['git', '-C', projectRoot, 'push', '-u', 'origin', 'main']
  ];

  return {
    requested: Boolean(options.githubCreate),
    mode,
    visibility,
    repository,
    command,
    publish: {
      mode,
      remote,
      commands: publishCommands
    }
  };
}

async function runTaskbrief(command: string[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command[0] ?? 'taskbrief', command.slice(1), { stdio: 'inherit' });

    child.once('error', (error) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        reject(new Error('taskbrief binary was not found on PATH. Install taskbrief or re-run without --taskbrief.'));
        return;
      }

      reject(error);
    });
    child.once('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`taskbrief failed with exit code ${code ?? 'unknown'} while generating docs/TASKS.md from docs/PRD.md.`));
    });
  });
}

async function runGithubCreate(command: string[]): Promise<void> {
  await runCommand(command, 'GitHub repository creation');
}

async function runGitPublish(commands: string[][]): Promise<void> {
  for (const command of commands) {
    await runCommand(command, `Git publish step "${command.join(' ')}"`);
  }
}

async function runCommand(command: string[], label: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command[0] ?? '', command.slice(1), { stdio: 'inherit' });

    child.once('error', reject);
    child.once('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`${label} failed with exit code ${code ?? 'unknown'}.`));
    });
  });
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'stackforge-project';
}

function nextPackageJsonTemplate(): string {
  return `{
  "name": "{{PACKAGE_NAME}}",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint .",
    "audit": "npm audit --omit=dev --audit-level=high"
  },
  "dependencies": {
    "next": "16.5.3",
    "react": "19.1.9",
    "react-dom": "19.1.9"
  },
  "devDependencies": {
    "@types/node": "22.20.1",
    "@types/react": "19.1.17",
    "@types/react-dom": "19.1.11",
    "eslint": "9.39.5",
    "eslint-config-next": "16.5.3",
    "typescript": "5.9.3"
  },
  "overrides": {
    "postcss": "8.5.23",
    "sharp": "0.35.5",
    "source-map-js": "1.2.2"
  }
}
`;
}

function nextEslintConfigTemplate(): string {
  return `import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextVitals,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"])
]);
`;
}

function nextGitignoreTemplate(): string {
  return `node_modules/
.next/
out/
build/
`;
}

function nextEnvironmentDeclarationTemplate(): string {
  return `/// <reference types="next" />
/// <reference types="next/image-types/global" />
import "./.next/types/routes.d.ts";
import "./.next/types/root-params.d.ts";

// NOTE: This file should not be edited
// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.
`;
}

function nextTypeScriptConfigTemplate(): string {
  return `{
  "compilerOptions": {
    "target": "ES2017",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true,
    "plugins": [{ "name": "next" }]
  },
  "include": ["next-env.d.ts", ".next/types/**/*.ts", ".next/dev/types/**/*.ts", "**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules"]
}
`;
}

function pythonProjectTemplate(): string {
  return `[project]
name = "{{PACKAGE_NAME}}"
version = "0.1.0"
description = "{{PROJECT_DESCRIPTION}}"
requires-python = ">=3.11"
dependencies = ["fastapi>=0.115.0", "uvicorn>=0.34.0"]

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[tool.hatch.build.targets.wheel]
packages = ["src/{{PACKAGE_MODULE}}"]
`;
}
