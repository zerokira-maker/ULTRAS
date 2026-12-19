/**
 * Text catalog: what the simulation needs to know about i18n texts without
 * loading a language at runtime. Built once from the source language (it.json).
 *
 *   variants  base key -> number of variants. A variant group is an object whose
 *             keys are v1, v2, ... (optionally with i18next suffixes: v1_f, v1_other).
 *             K: { v1: ..., v2: ... } in it.json -> variants[K] = 2
 *   known     every usable key, with i18next context/plural suffixes stripped
 *             (key_f, key_one, key_other -> key) and variant groups included.
 *   params    key (as in `known`) -> interpolation params its text uses, union of
 *             all suffixes and, for a variant group, of all its variants.
 *             "{friend_g, gender(...)} {club}" -> ['friend_g', 'club'].
 *             The engine uses it so that no text is ever rendered with a raw {param}.
 */

type Tree = { [k: string]: unknown };

export interface TextCatalog {
  variants: Record<string, number>;
  known: Record<string, 1>;
  params: Record<string, string[]>;
}

const VARIANT_RE = /^v(\d+)(_\w+)?$/;
/** i18next context and plural suffixes used in this project. */
const SUFFIX_RE = /_(m|f|zero|one|two|few|many|other)$/;
/** Interpolation with single braces: {name} or {name, formatter(...)}. */
const PARAM_RE = /\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?:,[^}]*)?\}/g;

function stripSuffixes(key: string): string {
  let k = key;
  while (SUFFIX_RE.test(k)) k = k.replace(SUFFIX_RE, '');
  return k;
}

/** Interpolation params used by one template string. */
export function templateParams(text: string): string[] {
  return [...new Set([...text.matchAll(PARAM_RE)].map((m) => m[1] as string))];
}

export function buildTextCatalog(source: unknown): TextCatalog {
  const catalog: TextCatalog = { variants: {}, known: {}, params: {} };
  const addParams = (key: string, names: readonly string[]): void => {
    if (names.length === 0) return;
    const set = new Set([...(catalog.params[key] ?? []), ...names]);
    catalog.params[key] = [...set];
  };
  const walk = (node: Tree, prefix: string): void => {
    const entries = Object.entries(node);
    const isVariantGroup = entries.length > 0 && entries.every(([k]) => VARIANT_RE.test(k));
    if (isVariantGroup && prefix) {
      const ids = new Set(entries.map(([k]) => Number(VARIANT_RE.exec(k)?.[1])));
      catalog.variants[prefix] = ids.size;
      catalog.known[prefix] = 1;
    }
    for (const [k, v] of entries) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (typeof v === 'string') {
        const base = stripSuffixes(key);
        catalog.known[base] = 1;
        const names = templateParams(v);
        addParams(base, names);
        if (isVariantGroup && prefix) addParams(prefix, names);
      } else if (v && typeof v === 'object') walk(v as Tree, key);
    }
  };
  if (source && typeof source === 'object') walk(source as Tree, '');
  return catalog;
}

export function hasTextKey(catalog: TextCatalog, key: string): boolean {
  return catalog.known[key] === 1;
}

/** Union of the params used by `keys` (unknown keys contribute nothing). */
export function paramsOfKeys(catalog: TextCatalog, keys: readonly string[]): string[] {
  const set = new Set<string>();
  for (const k of keys) for (const n of catalog.params[k] ?? []) set.add(n);
  return [...set];
}
