import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const modules = new Map();
let hooks = null;
let addedLine = null;
let cartLines = [];
// Keep the real purchase panel/options; omit unrelated visual children.
const visualStub = new Proxy({}, { get: () => () => null });
function loadSource(relativePath) {
  const base = path.join(root, relativePath);
  const filename = [base, `${base}.ts`, `${base}.tsx`].find(existsSync);
  assert.ok(filename, relativePath);
  if (modules.has(filename)) return modules.get(filename).exports;
  const loaded = { exports: {} };
  modules.set(filename, loaded);
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  vm.runInNewContext(outputText, {
    console, process, setTimeout: () => 0, clearTimeout: () => {}, module: loaded, exports: loaded.exports,
    require: (specifier) => {
      if (specifier.startsWith("@phosphor-icons/")) return visualStub;
      if (specifier === "next-intl") return { useTranslations: () => key => key };
      if (specifier === "@/features/cart/hooks/use-cart-hydrated") return { useCartHydrated: () => true };
      if (specifier === "@/features/cart/api/cart-query") return { currentCartQueryOptions: () => ({}), currentCartQueryKey: () => ["cart"] };
      if (specifier === "server-only") return {};
      // Test-only hook dispatcher: panel markup uses React, experience callbacks
      // use a deterministic state harness without a browser or new dependency.
      /* eslint-disable react-hooks/rules-of-hooks, react-hooks/exhaustive-deps */
      if (specifier === "react") return {
        ...React,
        useState: (initial) => {
          if (!hooks) return React.useState(initial);
          const slot = hooks.index++;
          const state = hooks.state;
          if (!(slot in state)) state[slot] = typeof initial === "function" ? initial() : initial;
          return [state[slot], (value) => {
            state[slot] = typeof value === "function" ? value(state[slot]) : value;
          }];
        },
        useRef: (value) => {
          if (!hooks) return React.useRef(value);
          const slot = hooks.index++;
          return hooks.state[slot] ??= { current: value };
        },
        useEffect: (...args) => hooks ? (args[1]?.length === 1 && typeof args[1][0] === "string" ? args[0]() : undefined) : React.useEffect(...args),
      };
      /* eslint-enable react-hooks/rules-of-hooks, react-hooks/exhaustive-deps */
      if (specifier === "@tanstack/react-query") return {
        useQueryClient: () => ({ isMutating: () => 0, getQueryState: () => ({ data: { lines: cartLines } }) }),
        useQuery: () => ({ data: 20, isSuccess: true }),
        useMutation: () => ({ mutate: (input) => { addedLine = input; }, reset: () => {} }),
      };
      if (specifier === "@/features/cart/hooks/use-current-cart") return { useCurrentCart: () => ({ data: { lines: cartLines } }) };
      if (specifier === "@/features/location/components/browsing-city-provider") return { useBrowsingCity: () => ({ isChanging: false }) };
      if (specifier === "@/i18n/navigation") return { useRouter: () => ({}) };
      if (specifier === "@/features/cart/utils/product-quantity") return loadSource("src/features/cart/utils/product-quantity");
      if (specifier.startsWith("@/features/cart/")) return {};
      if (specifier.startsWith("@/components/") ||
          specifier.startsWith("@/features/products/components/")) return visualStub;
      return specifier.startsWith("@/")
        ? loadSource(`src/${specifier.slice(2)}`) : require(specifier);
    },
  }, { filename });
  return loaded.exports;
}

const { mapProductDtoToProductDetails } = loadSource("src/features/products/api/product-mappers");
const { parseProductDto } = loadSource("src/features/products/api/parse-product-dto");
const { parseVariantAttributes } = loadSource("src/lib/variant-attributes");
const { getResolvedVariantAvailability } = loadSource("src/features/products/server/product-availability-boundary");
const { resolveProductVariant } = loadSource("src/features/products/utils/product-variant-resolver");
const { ProductPurchasePanel } = loadSource("src/features/products/components/product-details/product-purchase-panel");
const { ProductPurchaseExperience } = loadSource("src/features/products/components/product-details/product-purchase-experience");
const { formatProductMessage } = loadSource("src/features/products/utils/format-product-message");

function productDtoWithKeys(firstKey = "length") {
  return {
    id: 17, slug: "product", name: "Product", description: null,
    sku: "PRODUCT", base_price: "100.00", badges: [], is_wishlist: false,
    personalization_max_length: null, personalization_fee: null,
    viewers_now: 0, times_ordered: 0, rating_average: 0, reviews_count: 0,
    category: { id: 5, name: "Gifts", slug: "gifts" }, images: [],
    is_personalizable: false, discount_percentage: 30, discount_end_at: null,
    variants: [
      { id: 49, attributes: { [firstKey]: "60 cm" }, discounted_price_incl_vat: "96.60" },
      { id: 50, attributes: { length: "40cm" }, discounted_price_incl_vat: "104.65" },
    ].map((variant) => ({
      ...variant, sku: `sku-${variant.id}`, effective_price: "120.00",
      effective_price_incl_vat: "138.00", discounted_price: "84.00",
      images: [`https://example.com/${variant.id}.jpg`],
      warehouse_stocks: [{ warehouse_id: 6, quantity: 100 }],
    })),
  };
}

function productWithKeys(firstKey = "length", maxCartItemQuantity = 20) {
  return mapProductDtoToProductDetails({
    ...productDtoWithKeys(firstKey), max_order_quantity: maxCartItemQuantity,
  });
}

function productWithAttributes(attributes) {
  const dto = productDtoWithKeys();
  dto.variants = attributes.map((entry, index) => ({
    ...dto.variants[0], id: 49 + index, sku: `INTERNAL-SKU-${index}`,
    attributes: entry,
  }));
  return mapProductDtoToProductDetails(dto);
}

async function renderOptions(product, warehouseId = 6, selectedOptions = product.variants[0]?.attributes ?? {}, showHeader = false, settingsLimit) {
  const availabilityByVariantId = await getResolvedVariantAvailability({
    variants: product.variants, warehouseId,
    maxOrderQuantity: product.maxCartItemQuantity ?? settingsLimit,
  });
  const markup = renderToStaticMarkup(React.createElement(ProductPurchasePanel, {
    product, availabilityByVariantId, availability: availabilityByVariantId["49"],
    selectedOptions, variant: showHeader ? product.variants[0] : null,
    locale: "en", remainingAddable: availabilityByVariantId["49"]?.maxOrderQuantity ?? null, quantity: 1,
    copy: {
      availability: { availableWithoutLimit: "Available", availableTemplate: "Available {max}", outOfStock: "Unavailable" },
      options: { labels: { size: "Size", color: "Color" }, colorOptionTemplate: "Color option {index}" },
      price: {}, skuTemplate: "SKU {sku}",
      socialProof: { timesOrdered: "Ordered", viewersNow: "Viewing" },
      quantity: { labelTemplate: "{value}", remainingHintTemplate: "Remaining {max}" },
    },
  }));
  const inputs = [...markup.matchAll(/<button\b[^>]*aria-pressed[^>]*>/g)].map(([input]) => input);
  return { availabilityByVariantId, inputs, markup };
}

test("PDP enables stocked options and preserves selected variant price, media and identity", async () => {
  const product = productWithKeys();
  const { inputs, availabilityByVariantId } = await renderOptions(product);
  assert.equal(inputs.length, 2);
  assert.ok(inputs.every((input) => !input.includes("disabled")));
  const selected = resolveProductVariant(product.variants, { length: "40cm" });
  assert.equal(selected.id, "50");
  assert.equal(selected.pricing.current.amount, 104.65);
  assert.equal(selected.imageIds[0], "url:https://example.com/50.jpg");
  assert.equal(availabilityByVariantId[selected.id].maxOrderQuantity, 20);
});

test("PDP disables zero stock and missing warehouse stock and updates on warehouse switching", async () => {
  const product = productWithKeys("lenth");
  product.variants[0].warehouseStocks.push({ warehouseId: 7, quantity: 0 });
  product.variants[1].warehouseStocks.push({ warehouseId: 7, quantity: 3 });
  for (const [warehouseId, disabled] of [[6, [false, false]], [7, [true, false]], [8, [true, true]], [6, [false, false]]]) {
    const { inputs, availabilityByVariantId } = await renderOptions(product, warehouseId);
    assert.deepEqual(inputs.map((input) => input.includes("disabled")), disabled);
    if (warehouseId === 7) assert.equal(availabilityByVariantId["50"].maxOrderQuantity, 3);
  }
});

test("exact inconsistent keys remain distinct customer option groups", async () => {
  const product = productWithKeys("lenth");
  assert.deepEqual(Array.from(product.options, (option) => option.key), ["lenth", "length"]);
  const { inputs, availabilityByVariantId } = await renderOptions(product);
  assert.equal(availabilityByVariantId["50"].status, "available");
  assert.match(inputs[0], /value="60 cm"/);
  assert.match(inputs[1], /value="40cm"/);
  assert.ok(!inputs[1].includes("disabled"));
});

test("ambiguous combinations are disabled while distinct disjoint maps remain selectable", async () => {
  for (const [attributes, ambiguous] of [
    [[{}, {}], true],
    [[{ size: "M" }, { size: "M" }], true],
    [[{ material: "glass", height: "60" }, { finish: "matte", width: "40" }], false],
  ]) {
    const dto = productDtoWithKeys();
    dto.variants.forEach((variant, index) => { variant.attributes = attributes[index]; });
    const product = mapProductDtoToProductDetails(dto);
    const { inputs } = await renderOptions(product);
    assert.equal(inputs.length, product.options.reduce((count, option) => count + option.values.length, 0));
    assert.ok(inputs.every((input) => input.includes("disabled") === ambiguous));
  }
});

function createExperienceRenderer(product, availabilityByVariantId) {
  const state = [];
  return (nextProduct = product, nextAvailability = availabilityByVariantId) => {
    hooks = { index: 0, state };
    try {
      const tree = ProductPurchaseExperience({
        product: nextProduct, availabilityByVariantId: nextAvailability, locale: "en",
        copy: { panel: {}, purchase: { errors: { quantityLimitTemplate: "Maximum {max}", stockLimitTemplate: "Stock {max}" }, sticky: {} }, gallery: {} },
      });
      const elements = [];
      const visit = (element) => {
        if (!React.isValidElement(element)) return;
        elements.push(element);
        React.Children.forEach(element.props.children, visit);
      };
      visit(tree);
      return {
        panel: elements.find((element) => element.props.onSelectOption)?.props,
        gallery: elements.find((element) => element.props.onSelectImage)?.props,
      };
    } finally { hooks = null; }
  };
}

test("PDP selection changes exact price, gallery, quantity cap and Add-to-Cart variant ID", async () => {
  const product = productWithKeys();
  product.variants[1].warehouseStocks[0].quantity = 3;
  const availabilityByVariantId = await getResolvedVariantAvailability({
    variants: product.variants, warehouseId: 6, maxOrderQuantity: product.maxCartItemQuantity,
  });
  const render = createExperienceRenderer(product, availabilityByVariantId);
  for (let count = 0; count < 5; count++) render().panel.onIncreaseQuantity();
  render().panel.onSelectOption("length", "40cm");
  assert.equal(render().panel.quantity, 1);
  for (let count = 0; count < 3; count++) render().panel.onIncreaseQuantity();
  const { panel, gallery } = render();
  assert.equal(panel.variant.id, "50");
  assert.equal(panel.variant.pricing.current.amount, 104.65);
  assert.equal(gallery.selectedImageId, "url:https://example.com/50.jpg");
  assert.equal(panel.quantity, 3);
  assert.equal(panel.canAddToCart, true);
  panel.onAddToCart({ currentTarget: { closest: () => null } });
  assert.equal(addedLine.variantId, "50");
  assert.equal(addedLine.quantity, 3);
  availabilityByVariantId["49"] = { status: "out_of_stock" };
  render().panel.onSelectOption("length", "60 cm");
  assert.equal(render().panel.variant.id, "50");
});

test("exact case-sensitive keys create separate labeled groups and identical keys share one", async () => {
  const dto = productDtoWithKeys("lenth");
  dto.variants.push({ ...dto.variants[1], id: 51, attributes: { length: "20cm", Length: "upper" } });
  const product = mapProductDtoToProductDetails(dto);
  const { markup } = await renderOptions(product);
  const groups = [...markup.matchAll(/<fieldset[^>]*><legend[^>]*>(.*?)<\/legend>(.*?)<\/fieldset>/g)];
  assert.deepEqual(groups.map(([, label]) => label), ["Lenth", "Length", "Length"]);
  assert.match(groups[0][2], /60 cm/);
  assert.doesNotMatch(groups[0][2], /40cm/);
  assert.match(groups[1][2], /40cm/);
  assert.match(groups[1][2], /20cm/);
  assert.doesNotMatch(groups[1][2], /upper/);
  assert.match(groups[2][2], /upper/);
});

test("selection retains exact keys and never guesses an identity for a disjoint combination", async () => {
  const product = productWithKeys("lenth");
  const { availabilityByVariantId } = await renderOptions(product);
  const render = createExperienceRenderer(product, availabilityByVariantId);
  render().panel.onSelectOption("length", "40cm");
  const { inputs } = await renderOptions(product, 6, render().panel.selectedOptions);
  assert.match(inputs[0], /aria-pressed="true"/);
  assert.match(inputs[1], /aria-pressed="true"/);
  assert.equal(render().panel.canAddToCart, false);
  addedLine = null;
  render().panel.onAddToCart({ currentTarget: { closest: () => null } });
  assert.equal(addedLine, null);
});

test("Product limit parsing accepts null, missing, valid and zero; rejects malformed values", () => {
  const payload = { ...productDtoWithKeys(), variants: [] };
  for (const limit of [undefined, null, 0, 5, 150]) {
    const dto = parseProductDto({ ...payload, ...(limit === undefined ? {} : { max_order_quantity: limit }) });
    assert.equal(dto.max_order_quantity, limit);
    assert.equal(mapProductDtoToProductDetails(dto).maxCartItemQuantity, limit ?? undefined);
  }
  for (const limit of [-1, 1.5, "5", "", false, {}, [], NaN, Infinity]) {
    assert.throws(() => parseProductDto({ ...payload, max_order_quantity: limit }), /max_order_quantity/);
  }
});

test("effective limits use product limits or warehouse stock, preserve zero and update per warehouse", async () => {
  for (const [limit, expected] of [[undefined, 100], [null, 100], [7, 7], [150, 100], [0, 0]]) {
    const payload = productDtoWithKeys();
    // Preserve distinct combinations in the parser's isolated plain-object realm.
    const prototype = Object.getPrototypeOf(parseVariantAttributes(null));
    payload.variants = payload.variants.map((variant) => ({
      ...variant,
      attributes: Object.assign(Object.create(prototype), variant.attributes),
    }));
    if (limit !== undefined) payload.max_order_quantity = limit;
    const product = mapProductDtoToProductDetails(parseProductDto(payload));
    product.variants[0].warehouseStocks.push({ warehouseId: 7, quantity: 3 });
    const { availabilityByVariantId, markup } = await renderOptions(product);
    assert.equal(availabilityByVariantId["49"].maxOrderQuantity, expected);
    if (limit == null) {
      assert.match(markup, />Available</);
      assert.doesNotMatch(markup, /Available \d|Remaining \d/);
    } else {
      assert.match(markup, new RegExp(`Available ${expected}`));
    }
    const other = await renderOptions(product, 7);
    assert.equal(other.availabilityByVariantId["49"].maxOrderQuantity, Math.min(expected, 3));
    assert.equal(other.availabilityByVariantId["50"].status, "out_of_stock");
    const missingWarehouse = await renderOptions(product, 8);
    assert.equal(missingWarehouse.availabilityByVariantId["49"].status, "out_of_stock");
    const render = createExperienceRenderer(product, availabilityByVariantId);
    assert.equal(render().panel.canAddToCart, expected > 0);
    addedLine = null;
    render().panel.onAddToCart({ currentTarget: { closest: () => null } });
    assert.equal(addedLine !== null, expected > 0);
  }
});

test("cart-held quantity across lines caps selector and Add; exhausted and zero limits block mutation", async () => {
  try {
    for (const [limit, held, remaining] of [[5, 2, 3], [5, 5, 0], [5, 6, 0], [0, 0, 0], [undefined, 98, 0]]) {
      const product = productWithKeys();
      product.maxCartItemQuantity = limit;
      cartLines = [
        { product: { id: "17" }, variant: { id: "49" }, quantity: Math.floor(held / 2) },
        { product: { id: "17" }, variant: { id: "49" }, quantity: Math.ceil(held / 2) },
        { product: { id: "18" }, variant: { id: "50" }, quantity: 100 },
      ];
      const { availabilityByVariantId } = await renderOptions(product);
      const render = createExperienceRenderer(product, availabilityByVariantId);
      for (let count = 0; count < 6; count++) render().panel.onIncreaseQuantity();
      const { panel } = render();
      assert.equal(panel.quantity, remaining);
      assert.equal(panel.remainingAddable, remaining);
      assert.equal(panel.canAddToCart, remaining > 0);
      addedLine = null;
      panel.onAddToCart({ currentTarget: { closest: () => null } });
      assert.equal(addedLine?.quantity ?? 0, remaining);
    }
  } finally { cartLines = []; }
});

test("existing selection clamps immediately when warehouse stock or product limit changes", async () => {
  const product = productWithKeys();
  product.variants[0].warehouseStocks.push({ warehouseId: 7, quantity: 2 });
  const { availabilityByVariantId } = await renderOptions(product);
  const render = createExperienceRenderer(product, availabilityByVariantId);
  for (let count = 0; count < 8; count++) render().panel.onIncreaseQuantity();
  const other = await renderOptions(product, 7);
  assert.equal(render(product, other.availabilityByVariantId).panel.quantity, 2);
  const updatedProduct = { ...product, maxCartItemQuantity: 1 };
  const updated = await renderOptions(updatedProduct);
  assert.equal(render(updatedProduct, updated.availabilityByVariantId).panel.quantity, 1);
  const zero = await renderOptions({ ...product, maxCartItemQuantity: 0 });
  assert.equal(render(product, zero.availabilityByVariantId).panel.canAddToCart, false);
});

test("PDP and Quick Add use effective product limits, with settings only as fallback", () => {
  const page = readFileSync(path.join(root, "src/app/[locale]/(storefront)/products/[slug]/page.tsx"), "utf8");
  const quickAdd = readFileSync(path.join(root, "src/features/products/server/quick-add-selection-boundary.ts"), "utf8");
  for (const source of [page, quickAdd]) {
    assert.match(source, /getPublicSettings\(locale\)/);
    assert.match(source, /product\.maxCartItemQuantity \?\? settings\.maxCartItemQuantity/);
  }
  assert.match(page, /maxOrderQuantity,\s*variants: product\.variants/);
  assert.match(quickAdd, /maxOrderQuantity: product\.maxCartItemQuantity/);
  const cartPage = readFileSync(path.join(root, "src/app/[locale]/(storefront)/cart/page.tsx"), "utf8");
  assert.match(cartPage, /maxQuantity=\{settings\.maxCartItemQuantity\}/);
});

test("QA11 stock 20 and store cap 10 use product cap 4 for messages, controls and cart-held remainder", async () => {
  try {
    const product = productWithKeys("length", 4);
    product.variants[0].warehouseStocks[0].quantity = 20;
    const { availabilityByVariantId, markup } = await renderOptions(product, 6, undefined, false, 10);
    assert.equal(availabilityByVariantId["49"].maxOrderQuantity, 4);
    assert.match(markup, /Available 4/);
    assert.doesNotMatch(markup, /Remaining 4/);
    const render = createExperienceRenderer(product, availabilityByVariantId);
    for (let count = 0; count < 8; count++) render().panel.onIncreaseQuantity();
    assert.match(render().panel.limitNotice, /4/);
    assert.equal(render().panel.quantity, 4);
    assert.equal(render().panel.remainingAddable, 4);
    addedLine = null;
    render().panel.onAddToCart({ currentTarget: { closest: () => null } });
    assert.equal(addedLine.quantity, 4);
    cartLines = [{ product: { id: product.id }, variant: { id: "49" }, quantity: 2 }];
    assert.equal(render().panel.remainingAddable, 2);
    assert.equal(render().panel.quantity, 2);
    cartLines = [{ product: { id: product.id }, variant: { id: "49" }, quantity: 4 }];
    assert.equal(render().panel.remainingAddable, 0);
    assert.equal(render().panel.canAddToCart, false);

    for (const locale of ["en", "ar"]) {
      const messages = JSON.parse(readFileSync(path.join(root, `src/messages/${locale}/common.json`), "utf8"));
      const copy = messages.productDetails;
      assert.match(formatProductMessage(copy.availability.available, { max: 4 }), /4/);
      assert.match(formatProductMessage(copy.quantity.remainingHint, { max: 2 }), /2/);
    }
  } finally { cartLines = []; }
});

test("store cap preserves lower stock and optional product-specific limit", async () => {
  const product = productWithKeys("length", null);
  product.variants[0].warehouseStocks[0].quantity = 3;
  const lowStock = await renderOptions(product, 6, undefined, false, 4);
  assert.equal(lowStock.availabilityByVariantId["49"].maxOrderQuantity, 3);
  const lowerProductLimit = { ...product, maxCartItemQuantity: 2 };
  const productCapped = await renderOptions(lowerProductLimit, 6, undefined, false, 4);
  assert.equal(productCapped.availabilityByVariantId["49"].maxOrderQuantity, 2);
  const higherEffectiveLimit = { ...product, maxCartItemQuantity: 20 };
  higherEffectiveLimit.variants[0].warehouseStocks[0].quantity = 100;
  const notOverridden = await renderOptions(higherEffectiveLimit, 6, undefined, false, 4);
  assert.equal(notOverridden.availabilityByVariantId["49"].maxOrderQuantity, 20);
});

test("Size selectors render each customer value once, with no SKU in text or accessible names", async () => {
  const product = productWithAttributes([{ size: "S" }, { size: "M" }, { size: "L" }, { size: "L" }]);
  const { markup, inputs } = await renderOptions(product);
  assert.equal(inputs.length, 3);
  assert.deepEqual(inputs.map((input) => /aria-label="([^"]+)"/.exec(input)[1]), ["Size S", "Size M", "Size L"]);
  const values = [...markup.matchAll(/<button\b[^>]*aria-pressed[^>]*>(.*?)<\/button>/g)]
    .map(([, body]) => body.replace(/<[^>]*>/g, ""));
  assert.deepEqual(values, ["S", "M", "L"]);
  assert.doesNotMatch(markup, /INTERNAL-SKU|title=/);
  assert.match(inputs[2], /disabled/);
  assert.equal(resolveProductVariant(product.variants, { size: "L" }), null);
});

test("Color remains swatch-only with numbered localized accessible names and no HEX text", async () => {
  const product = productWithAttributes([{ color: "#FF0000" }, { color: "#0000FF" }]);
  const { markup, inputs } = await renderOptions(product);
  assert.deepEqual(inputs.map((input) => /aria-label="([^"]+)"/.exec(input)[1]), ["Color option 1", "Color option 2"]);
  const visibleText = markup.replace(/<[^>]*>/g, "");
  assert.doesNotMatch(visibleText, /#[0-9A-Fa-f]{6}|INTERNAL-SKU/);
  assert.doesNotMatch(markup, /title=|aria-label="[^"]*(?:#|SKU)/);
});

test("SKU below the Product name remains, while default variants produce no SKU selector", async () => {
  const product = productWithAttributes([{}]);
  const { markup, inputs } = await renderOptions(product, 6, {}, true);
  assert.equal(inputs.length, 0);
  assert.match(markup, /<h1[^>]*>Product<\/h1><p[^>]*>SKU \u2068INTERNAL-SKU-0\u2069<\/p>/);
  assert.equal((markup.match(/INTERNAL-SKU-0/g) ?? []).length, 1);
});

test("full customer combinations resolve exact IDs, retain other choices and block ambiguous Add", async () => {
  const product = productWithAttributes([
    { size: "S", color: "red" },
    { size: "L", color: "red" },
    { size: "L", color: "red" },
    { size: "L", color: "blue" },
  ]);
  const { availabilityByVariantId } = await renderOptions(product);
  const render = createExperienceRenderer(product, availabilityByVariantId);
  render().panel.onSelectOption("size", "L");
  assert.deepEqual({ ...render().panel.selectedOptions }, { size: "L", color: "red" });
  assert.equal(render().panel.canAddToCart, false);
  addedLine = null;
  render().panel.onAddToCart({ currentTarget: { closest: () => null } });
  assert.equal(addedLine, null);
  render().panel.onSelectOption("color", "blue");
  assert.deepEqual({ ...render().panel.selectedOptions }, { size: "L", color: "blue" });
  assert.equal(render().panel.variant.id, "52");
  assert.equal(render().panel.canAddToCart, true);
  render().panel.onAddToCart({ currentTarget: { closest: () => null } });
  assert.equal(addedLine.variantId, "52");
  assert.equal("sku" in addedLine, false);
  // Both values exist independently, but this full combination does not.
  render().panel.onSelectOption("size", "S");
  assert.equal(render().panel.canAddToCart, false);
  addedLine = null;
  render().panel.onAddToCart({ currentTarget: { closest: () => null } });
  assert.equal(addedLine, null);
});
