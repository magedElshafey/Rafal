export function isCatalogueRoute(path: string) {
  return path === "" || /^\/(?:search\/?|(?:products|categories)(?:\/[^/]+)?\/?)$/.test(path);
}

export function isCatalogueRead(path: string) {
  return /^(?:home|settings\/public|categories(?:\/[^/]+)?|products(?:\/[^/]+(?:\/(?:related|complementary|reviews))?)?)$/.test(path) &&
    path !== "products/quick-add";
}
