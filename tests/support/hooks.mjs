/**
 * Node test loader for pure TypeScript logic (no Jest/Babel needed):
 *  - resolves the "@/…" alias and extensionless imports to src/*.ts,
 *  - stubs React Native-only modules the logic imports for constants.
 * Node 22.18+ strips TypeScript types natively.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
// Repo root, two levels up from tests/support/.
const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const STUBS = {
  // Every icon the domain code imports, as its own name (read from the import lists).
  'lucide-react-native': 'export const ' + lucideNames().map(n => `${n} = '${n}'`).join(', ') + ';',
  '@/theme': "export const categoryHues = ['amber','emerald','blue','coral','purple','indigo','green','sky','pink','violet','cyan','teal','slate'];",
  'react-native': "export const Platform = { OS: 'ios', select: (o) => o.ios ?? o.default };",
  'expo-constants': 'export default { expoConfig: { extra: {} } };',
  'expo-secure-store': 'const m = new Map(); export async function getItemAsync(k) { return m.get(k) ?? null; } export async function setItemAsync(k, v) { m.set(k, v); } export async function deleteItemAsync(k) { m.delete(k); }',
};
function lucideNames() {
  const names = new Set();
  for (const file of ['src/domain/iconRegistry.ts', 'src/domain/itemIcons.ts', 'src/domain/categoryEngine.ts']) {
    const src = readFileSync(`${ROOT}/${file}`, 'utf8');
    for (const m of src.matchAll(/import\s*{([^}]*)}\s*from\s*'lucide-react-native'/g)) {
      for (const part of m[1].split(',')) {
        const name = part.trim().replace(/^type\s+/, '');
        if (/^[A-Z]\w*$/.test(name) && !part.trim().startsWith('type ')) names.add(name);
      }
    }
  }
  return [...names];
}
function tsFile(base) {
  for (const ext of ['.ts', '/index.ts']) if (existsSync(base + ext)) return pathToFileURL(base + ext).href;
  return null;
}
export async function resolve(specifier, context, next) {
  if (STUBS[specifier]) return { url: 'data:text/javascript,' + encodeURIComponent(STUBS[specifier]), shortCircuit: true };
  if (specifier.startsWith('@/')) {
    const url = tsFile(`${ROOT}/src/${specifier.slice(2)}`);
    if (url) return { url, shortCircuit: true };
  }
  if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
    const base = new URL(specifier, context.parentURL).pathname;
    const url = tsFile(base);
    if (url) return { url, shortCircuit: true };
  }
  return next(specifier, context);
}
