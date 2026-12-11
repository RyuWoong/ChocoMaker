import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => readFileSync(path, 'utf8');
const readJSON = (path) => JSON.parse(read(path));
const marketplace = readJSON(resolve(root, '.agents/plugins/marketplace.json'));
const wonka = marketplace.plugins.find(({ name }) => name === 'wonka');
assert.ok(wonka, 'Wonka must be listed in the marketplace');
const pluginDir = resolve(root, wonka.source.path);

test('marketplace points to the Wonka plugin', () => {
  assert.equal(marketplace.name, 'choco-maker');
  assert.equal(wonka.source.source, 'local');
  assert.equal(pluginDir, resolve(root, 'plugins/wonka'));
  assert.equal(readJSON(resolve(pluginDir, 'plugin.json')).name, wonka.name);
});

test('portable and Codex manifests agree on identity and presentation', () => {
  const portable = readJSON(resolve(pluginDir, 'plugin.json'));
  const codex = readJSON(resolve(pluginDir, '.codex-plugin/plugin.json'));
  for (const field of ['name', 'version', 'description', 'repository']) {
    assert.equal(portable[field], codex[field], field);
  }
  assert.equal(portable.repository, 'https://github.com/RyuWoong/ChocoMaker');
  assert.deepEqual(portable.extensions['com.openai'].interface, codex.interface);
  assert.equal(resolve(pluginDir, codex.skills), resolve(pluginDir, 'skills'));
});

test('Wonka skills have matching names, descriptions, and existing reference files', () => {
  const skillsDir = resolve(pluginDir, 'skills');
  const names = readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name);
  for (const required of ['blueprint', 'dtc', 'drawing', 'prism', 'sparkle']) {
    assert.ok(names.includes(required), `Missing skill: ${required}`);
  }
  for (const name of names) {
    const file = resolve(skillsDir, name, 'SKILL.md');
    const skill = read(file);
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(skill)?.[1];
    assert.ok(frontmatter, `${name}: missing frontmatter`);
    assert.equal(/^name:\s*(\S+)/m.exec(frontmatter)?.[1], name);
    assert.match(frontmatter, /^description:\s*\S.+$/m);
    for (const [, target] of skill.matchAll(/\]\((references\/[^)]+)\)/g)) {
      assert.ok(statSync(resolve(dirname(file), target)).isFile(), `${name}: ${target}`);
    }
  }
});

for (const [skillName, displayName] of Object.entries({ prism: 'Prism', drawing: 'Drawing', dtc: 'Design to Code' })) {
  test(`${displayName} provides a display name and a nonempty picker description`, () => {
    const metadata = read(resolve(pluginDir, 'skills', skillName, 'agents/openai.yaml'));
    const fields = /^interface:[ \t]*\r?\n((?: +[^\n]*\n?)+)/m.exec(metadata)?.[1];
    assert.ok(fields, `Missing ${displayName} interface metadata`);
    assert.equal(/^  display_name: "([^"]+)"[ \t]*\r?$/m.exec(fields)?.[1], displayName);
    const description = /^  short_description: "([^"\r\n]*)"[ \t]*\r?$/m.exec(fields)?.[1];
    assert.ok(description?.trim(), `Missing or blank ${displayName} short_description`);
  });
}
