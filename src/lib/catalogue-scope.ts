export function isCatalogueRoute(path: string) {
  if (/^\/(?:account\/)?orders\/RF-[A-Za-z0-9-]+\/returns\/(?:new|[1-9]\d*\/submitted)\/?$/.test(path)) return true;
  if (/^\/(?:blog(?:\/[^/]+)?|about(?:-us)?|contact|offers|notifications|account\/(?:settings|loyalty)|affiliate(?:\/(?:login|dashboard|orders|code|payouts|terms|change-password))?|affiliate-program)\/?$/.test(path)) return true;
  if (/^\/(?:cart|checkout(?:\/payment-result)?|account\/(?:profile|addresses|wishlist|orders(?:\/RF-[A-Za-z0-9-]+)?)|orders\/RF-[A-Za-z0-9-]+\/(?:confirmation|verify))\/?$/.test(path)) return true;
  return path === "" || path === "/track-order" || path === "/account" || /^\/(?:login(?:\/verify)?|register|auth\/cart-recovery)\/?$/.test(path) || /^\/(?:search\/?|(?:privacy|terms|returns|shipping)\/?|(?:products|categories)(?:\/[^/]+)?\/?)$/.test(path);
}

export function isCatalogueRead(path: string) {
  return /^(?:about-us|offers|pages\/(?:privacy-policy|terms-and-conditions|return-policy|shipping-policy)|home|settings\/public|categories(?:\/[^/]+)?|products(?:\/[^/]+(?:\/(?:related|complementary|reviews))?)?)$/.test(path) &&
    path !== "products/quick-add";
}
