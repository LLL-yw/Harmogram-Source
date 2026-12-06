// Check production request/constructor fields against the real pinned TDLib TL schema.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const schemaPath = process.argv[2] ?? 'native-deps/sources/td-c15d3f5a/td/generate/scheme/td_api.tl';
const schema = await readFile(path.resolve(root, schemaPath), 'utf8');
const definitions = new Map();
for (const line of schema.split(/\r?\n/)) {
  const definition = /^([A-Za-z][A-Za-z0-9_]*)\s*(.*?)\s*=\s*\S+;$/.exec(line);
  if (!definition) continue;
  definitions.set(definition[1], new Set([...definition[2].matchAll(/([a-zA-Z_][a-zA-Z0-9_]*):/g)].map((match) => match[1])));
}
const failures = [];
let checked = 0;
const corePath = path.join(root, 'entry/src/main/ets/core');
for (const filename of await readdir(corePath)) {
  if (!filename.endsWith('.ts')) continue;
  // The offline fixture transport also emits app-private events; it is never sent to TDLib.
  if (filename === 'DemoTransport.ts' || filename === 'DemoFolders.ts' || filename === 'DemoSocial.ts' || filename === 'DemoProxies.ts' || filename === 'DemoReactions.ts' || filename === 'DemoDevices.ts' || filename === 'DemoPhonePrivacy.ts' || filename === 'DemoLoginTransport.ts') continue;
  const source = ts.createSourceFile(filename, await readFile(path.join(corePath, filename), 'utf8'), ts.ScriptTarget.Latest, true);
  const propertyName = (property) => property.name &&
    (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) ? property.name.text : undefined;
  const check = (name, object, position) => {
    const fields = definitions.get(name);
    const location = source.getLineAndCharacterOfPosition(position);
    const label = `${filename}:${location.line + 1} ${name}`;
    checked++;
    if (!fields) { failures.push(`${label}: missing TDLib definition`); return; }
    if (!object || !ts.isObjectLiteralExpression(object)) return;
    for (const property of object.properties) {
      const key = propertyName(property);
      if (key && !key.startsWith('@') && !fields.has(key)) failures.push(`${label}: unknown field ${key}`);
    }
  };
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'request' && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
      check(node.arguments[0].text, node.arguments[1], node.pos);
    }
    if (ts.isObjectLiteralExpression(node)) {
      const type = node.properties.find((property) => propertyName(property) === '@type');
      if (type && ts.isPropertyAssignment(type) && ts.isStringLiteral(type.initializer) && type.initializer.text) {
        check(type.initializer.text, node, node.pos);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}
if (failures.length) throw new Error(failures.join('\n'));
console.log(`TDLib schema check passed: ${checked} production request/constructor sites. This is not a runtime RPC test.`);
