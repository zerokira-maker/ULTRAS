/**
 * Italian articles in front of club names: "{club, del}" -> "dell'AC ...",
 * "{club, il_cap}" -> "La SS ...". The article of each club is data
 * (world/clubs.json); only the Italian texts use these formatters.
 */
import clubsFile from '@/data/world/clubs.json';

type Article = 'il' | 'lo' | 'la' | "l'";

/** Preposition + article, per article of the noun. */
const FORMS: Record<string, Record<Article, string>> = {
  il: { il: 'il ', lo: 'lo ', la: 'la ', "l'": "l'" },
  del: { il: 'del ', lo: 'dello ', la: 'della ', "l'": "dell'" },
  al: { il: 'al ', lo: 'allo ', la: 'alla ', "l'": "all'" },
  dal: { il: 'dal ', lo: 'dallo ', la: 'dalla ', "l'": "dall'" },
  nel: { il: 'nel ', lo: 'nello ', la: 'nella ', "l'": "nell'" },
  sul: { il: 'sul ', lo: 'sullo ', la: 'sulla ', "l'": "sull'" },
};

const ARTICLES = new Map(clubsFile.clubs.map((c) => [c.name, c.article as Article]));

/** Every formatter name: each form, plain and capitalised. */
export const ARTICLE_FORMATS = Object.keys(FORMS).flatMap((f) => [f, `${f}_cap`]);

export function withArticle(name: string, format: string): string {
  const [form = 'il', cap] = format.split('_');
  const prefix = FORMS[form]?.[ARTICLES.get(name) ?? 'il'] ?? '';
  return (cap ? prefix.charAt(0).toUpperCase() + prefix.slice(1) : prefix) + name;
}
