// URL slugs for /agents/[city]/[name]. ASCII, lowercase, hyphenated.

export function slugify(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function isSlug(value) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(value || ""));
}

export function pagePath(citySlug, nameSlug) {
  return "/agents/" + slugify(citySlug) + "/" + slugify(nameSlug);
}

export function pageUrl(citySlug, nameSlug, origin) {
  return String(origin || "https://www.roleflow.io").replace(/\/$/, "") + pagePath(citySlug, nameSlug);
}

export function pageSlug(citySlug, nameSlug) {
  return slugify(citySlug) + "/" + slugify(nameSlug);
}

export function articlePath(citySlug, nameSlug, articleSlug) {
  return pagePath(citySlug, nameSlug) + "/articles/" + slugify(articleSlug);
}

export function articleUrl(citySlug, nameSlug, articleSlug, origin) {
  return String(origin || "https://www.roleflow.io").replace(/\/$/, "") + articlePath(citySlug, nameSlug, articleSlug);
}

export function llmsPath(citySlug, nameSlug) {
  return pagePath(citySlug, nameSlug) + "/llms.txt";
}
