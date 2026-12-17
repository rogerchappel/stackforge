#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { listTemplates, TEMPLATE_KEYS, TEMPLATE_REGISTRY } from '../dist/templates.js';

const expectedKeys = ['agent-skill', 'next-app', 'oss-cli', 'python-api'];
const keys = [...TEMPLATE_KEYS];

if (JSON.stringify(keys) !== JSON.stringify(expectedKeys)) {
  throw new Error(`Template keys are not deterministic. Expected ${expectedKeys.join(', ')}, got ${keys.join(', ')}`);
}

const registryKeys = Object.keys(TEMPLATE_REGISTRY).sort();
if (JSON.stringify(registryKeys) !== JSON.stringify(expectedKeys)) {
  throw new Error(`Registry keys mismatch. Expected ${expectedKeys.join(', ')}, got ${registryKeys.join(', ')}`);
}

const templates = listTemplates();
if (templates.length !== expectedKeys.length) {
  throw new Error(`Expected ${expectedKeys.length} templates, got ${templates.length}`);
}

for (const [index, template] of templates.entries()) {
  const expectedKey = expectedKeys[index];
  if (template.key !== expectedKey) {
    throw new Error(`Template at index ${index} should be ${expectedKey}, got ${template.key}`);
  }

  if (!template.name || !template.description || !template.category) {
    throw new Error(`Template ${template.key} is missing required metadata`);
  }
}

const cliOutput = execFileSync(process.execPath, ['dist/index.js', 'templates'], { encoding: 'utf8' });
const parsed = JSON.parse(cliOutput);
if (JSON.stringify(parsed.templates) !== JSON.stringify(templates)) {
  throw new Error('CLI templates output does not match typed registry');
}

const nextAppLock = JSON.parse(readFileSync(new URL('../templates/next-app/package-lock.json', import.meta.url), 'utf8'));
const nanoid = nextAppLock.packages?.['node_modules/nanoid'];
if (!nanoid?.version) {
  throw new Error('Next.js template lockfile is missing nanoid');
}

const minimumNanoidVersion = [3, 3, 17];
const nanoidVersion = nanoid.version.split('.').map(Number);
const firstDifference = nanoidVersion.findIndex((part, index) => part !== minimumNanoidVersion[index]);
const nanoidIsSupported = nanoidVersion.length === 3
  && nanoidVersion.every(Number.isInteger)
  && (firstDifference === -1 || nanoidVersion[firstDifference] > minimumNanoidVersion[firstDifference]);
if (!nanoidIsSupported) {
  throw new Error(`Next.js template requires nanoid >=3.3.17, got ${nanoid.version}`);
}

console.log('template registry check passed');
