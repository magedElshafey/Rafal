import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { getAccessToken } from "@/features/auth/server/auth-session";
import {
  customerRequest,
  returnsPath,
  failureStatus,
  validationFields,
  readReturnContext,
} from "@/features/order-returns/server/partial-returns.server";
import {
  faultReasons,
  isCustomerReturn,
  validPhoto,
} from "@/features/order-returns/api/laravel-returns";

export async function POST(
  request: Request,
  context: { params: Promise<{ orderNumber: string }> },
) {
  const locale = request.headers.get("Accept-Language");
  if (
    !hasLocale(routing.locales, locale) ||
    request.headers.get("origin") !== new URL(request.url).origin
  )
    return new Response(null, { status: 403 });
  if (!(await getAccessToken())) return new Response(null, { status: 401 });
  const { orderNumber } = await context.params;
  // Bound the bytes read by this route using the order's eligible line count.
  // Each line permits four 5 MB files, plus space for multipart headers and text.
  const eligibility = await readReturnContext(locale, orderNumber).catch(
    (error) => failureStatus(error),
  );
  if (typeof eligibility === "number")
    return new Response(null, { status: eligibility });
  if (!eligibility.can_request) return new Response(null, { status: 409 });
  const limit =
    eligibility.lines.filter((line) => line.returnable > 0).length *
    (4 * 5_000_000 + 65536);
  if (Number(request.headers.get("content-length")) > limit)
    return new Response(null, { status: 413 });
  if (!request.body) return new Response(null, { status: 400 });
  let size = 0;
  const bounded = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > limit) throw new Error("Upload too large");
        controller.enqueue(chunk);
      },
    }),
  );
  const body = await new Response(bounded, { headers: request.headers })
    .formData()
    .catch(() => null);
  if (size > limit) return new Response(null, { status: 413 });
  if (!body) return new Response(null, { status: 400 });
  for (const [key, value] of body) {
    if (value instanceof File) {
      if (
        !/^lines\[\d+\]\[photos\]\[\]$/.test(key) ||
        !validPhoto(value) ||
        body.getAll(key).length > 4
      )
        return new Response(null, { status: 422 });
    } else {
      const field =
        /^lines\[(\d+)\]\[(order_item_id|quantity|reason|notes)\]$/.exec(key);
      if (!field) return new Response(null, { status: 422 });
      const [, index, name] = field;
      if (
        name === "reason" &&
        faultReasons.has(value) &&
        !body.has(`lines[${index}][photos][]`)
      )
        return Response.json(
          { fields: [`lines.${index}.photos`] },
          { status: 422 },
        );
    }
  }
  try {
    const result = await customerRequest<{ success: boolean; data: unknown }>(
      locale,
      returnsPath(orderNumber),
      { method: "POST", body, signal: request.signal },
    );
    if (
      !result.success ||
      !isCustomerReturn(result.data) ||
      result.data.order_number !== orderNumber
    )
      return new Response(null, { status: 502 });
    return Response.json(result.data, {
      status: 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return Response.json(
      { fields: validationFields(error) },
      { status: failureStatus(error) },
    );
  }
}
