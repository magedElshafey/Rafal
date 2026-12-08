import "server-only";

function getRequiredUrl(name: string, value: string | undefined): URL {
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  try {
    return new URL(value);
  } catch {
    throw new Error(
      `Invalid ${name} environment variable: "${value}". Expected an absolute URL.`,
    );
  }
}

export const serverEnv = {
  siteUrl: getRequiredUrl("SITE_URL", process.env.SITE_URL),
  apiBaseUrl: getRequiredUrl("API_BASE_URL", process.env.API_BASE_URL),
};

if (process.env.RAFAL_MULTI_COUNTRY_MOCK === "1") {
  const browserUrl = getRequiredUrl("NEXT_PUBLIC_API_BASE_URL", process.env.NEXT_PUBLIC_API_BASE_URL);
  if (process.env.NODE_ENV !== "development" || serverEnv.apiBaseUrl.href !== browserUrl.href ||
    serverEnv.apiBaseUrl.protocol !== "http:" || serverEnv.apiBaseUrl.hostname !== "127.0.0.1") {
    throw new Error("The storefront store mock requires development and matching loopback API base URLs.");
  }
}
