/** Texts of «Imprese»: one file per story and language (ventures/<id>.it.json), read as venture.<id>; ui.*.json as ventureUi. */
type Tree = { [k: string]: unknown };
const files = import.meta.glob<Tree>('./ventures/*.json', { eager: true, import: 'default' });

function textsOf(language: 'it' | 'en'): { venture: Record<string, Tree>; ventureUi: Tree } {
  const out: { venture: Record<string, Tree>; ventureUi: Tree } = { venture: {}, ventureUi: {} };
  for (const [path, tree] of Object.entries(files)) {
    const m = /\/([^/]+)\.(it|en)\.json$/.exec(path);
    if (!m || m[2] !== language) continue;
    if (m[1] === 'ui') out.ventureUi = tree;
    else out.venture[m[1] as string] = tree;
  }
  return out;
}

export const VENTURE_TEXTS = { it: textsOf('it'), en: textsOf('en') } as const;
