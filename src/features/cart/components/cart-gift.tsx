"use client";

import { useDeliveryDialCode } from "@/components/providers/store-directory-provider";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type Locale, useTranslations } from "next-intl";
import { type FormEvent, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { FieldFeedback } from "@/components/ui/field";
import { InputField } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { updateCartGift } from "@/features/cart/actions/update-cart-gift";
import { beginRecommendationTransition } from "@/features/cart/api/cart-recommendation-lifecycle";
import {
  cartMutationKey,
  cartMutationScope,
} from "@/features/cart/api/cart-mutation";
import {
  currentCartQueryKeyRoot,
  setCurrentCartQueryData,
} from "@/features/cart/api/cart-query";
import {
  canonicalGiftRecipientDraft,
  emptyGiftRecipientDraft,
  GiftRecipientFields,
  giftRecipientDraft,
  type GiftRecipientDraft,
  type GiftRecipientDraftField,
  validateGiftRecipientDraft,
} from "@/features/cart/components/gift-recipient-fields";
import type {
  CartGiftError,
  CartSnapshot,
  UpdateCartGiftInput,
} from "@/features/cart/types/cart.types";
import { formatStoreMobileForDisplay } from "@/lib/phone/store-mobile";

type GiftDraft = GiftRecipientDraft & {
  message: string;
  isAnonymous: boolean;
  senderName: string;
  hidePrice: boolean;
};

type GiftEditingMode = "new" | "existing";
type GiftDraftField = keyof GiftDraft;
type GiftDraftErrors = Partial<Record<GiftDraftField, "required" | "invalidField" | "senderLength" | "cardLength">>;

const backendFields: Record<GiftDraftField, string> = {
  name: "recipient.name",
  phone: "recipient.phone",
  city: "recipient.city_id",
  district: "recipient.district",
  streetDetails: "recipient.street_details",
  message: "gift_card_text",
  isAnonymous: "is_anonymous",
  senderName: "gift_sender_name",
  hidePrice: "gift_hide_price",
};

function emptyGiftDraft(accountFirstName: string): GiftDraft {
  return {
    ...emptyGiftRecipientDraft(),
    message: "",
    isAnonymous: false,
    senderName: accountFirstName,
    hidePrice: true,
  };
}

function persistedGiftDraft(gift: CartSnapshot["gift"]): GiftDraft {
  const { recipient } = gift;
  return {
    ...(recipient ? giftRecipientDraft(recipient) : emptyGiftRecipientDraft()),
    message: gift.message ?? "",
    isAnonymous: gift.isAnonymous,
    senderName: gift.isAnonymous ? "" : gift.senderName ?? "",
    hidePrice: gift.hidePrice,
  };
}

function GiftSummary({
  gift,
  busy,
  onEdit,
}: {
  gift: CartSnapshot["gift"];
  busy: boolean;
  onEdit: () => void;
}) {
  const t = useTranslations("Common.cartPage.gift");
  const id = useId();
  const { recipient } = gift;

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="mt-5 rounded-md border border-gray-200 bg-gray-50 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 id={`${id}-title`} className="type-body font-bold text-gray-1000">
            {t("savedTitle")}
          </h3>
          {recipient ? (
            <dl className="mt-3 grid gap-x-6 gap-y-3 type-body-sm text-gray-600 sm:grid-cols-2">
              <div>
                <dt className="type-caption text-gray-500">{t("name")}</dt>
                <dd className="mt-0.5 text-gray-1000">{recipient.name}</dd>
              </div>
              <div>
                <dt className="type-caption text-gray-500">{t("phone")}</dt>
                <dd className="mt-0.5 text-gray-1000">
                  <bdi dir="ltr">
                    {formatStoreMobileForDisplay(recipient.phone)}
                  </bdi>
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="type-caption text-gray-500">{t("savedAddress")}</dt>
                <dd className="mt-0.5 text-gray-1000">
                  {[recipient.city.name, recipient.district, recipient.streetDetails].join(`${t("addressSeparator")} `)}
                </dd>
              </div>
              {gift.message ? (
                <div className="sm:col-span-2">
                  <dt className="type-caption text-gray-500">{t("message")}</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-gray-1000">{gift.message}</dd>
                </div>
              ) : null}
              {!gift.isAnonymous && gift.senderName ? <div><dt className="type-caption text-gray-500">{t("senderName")}</dt><dd className="mt-0.5 text-gray-1000">{gift.senderName}</dd></div> : null}
              <div><dt className="type-caption text-gray-500">{t("hidePrice")}</dt><dd className="mt-0.5 text-gray-1000">{gift.hidePrice ? t("yes") : t("no")}</dd></div>
            </dl>
          ) : null}
          {gift.isAnonymous ? (
            <p className="mt-3 type-caption text-gray-600">{t("anonymousSummary")}</p>
          ) : null}
        </div>
        <Button size="sm" variant="outline" disabled={busy} onClick={onEdit}>
          {t("edit")}
        </Button>
      </div>
    </section>
  );
}

function GiftEditor({
  initialDraft,
  locale,
  busy,
  onCancel,
  onSave,
}: {
  initialDraft: GiftDraft;
  locale: Locale;
  busy: boolean;
  onCancel: () => void;
  onSave: (draft: GiftDraft) => Promise<CartGiftError | null>;
}) {
  const t = useTranslations("Common.cartPage.gift");
  const id = useId();
  const dialCode = useDeliveryDialCode(locale);
  const [draft, setDraft] = useState(initialDraft);
  const [errorKeys, setFieldErrors] = useState<GiftDraftErrors>({});
  const fieldErrors = {
    name: errorKeys.name ? t(errorKeys.name) : undefined,
    phone: errorKeys.phone ? t(errorKeys.phone) : undefined,
    city: errorKeys.city ? t(errorKeys.city) : undefined,
    district: errorKeys.district ? t(errorKeys.district) : undefined,
    streetDetails: errorKeys.streetDetails ? t(errorKeys.streetDetails) : undefined,
    message: errorKeys.message ? t(errorKeys.message) : undefined,
    isAnonymous: errorKeys.isAnonymous ? t(errorKeys.isAnonymous) : undefined,
    senderName: errorKeys.senderName ? t(errorKeys.senderName) : undefined,
    hidePrice: errorKeys.hidePrice ? t(errorKeys.hidePrice) : undefined,
  };

  const updateDraft = <Field extends GiftDraftField>(
    field: Field,
    value: GiftDraft[Field],
  ) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };
  const updateRecipientDraft = <Field extends GiftRecipientDraftField>(
    field: Field,
    value: GiftRecipientDraft[Field],
  ) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;

    const nextErrors: GiftDraftErrors = {
      ...validateGiftRecipientDraft(
        draft,
        "required",
        "invalidField",
        dialCode,
      ),
    };
    if (!draft.isAnonymous && (draft.senderName.trim().length < 2 || draft.senderName.trim().length > 30)) nextErrors.senderName = "senderLength";
    if (draft.message.length > 150) nextErrors.message = "cardLength";
    setFieldErrors(nextErrors);
    const recipient = canonicalGiftRecipientDraft(draft, dialCode);
    if (Object.keys(nextErrors).length > 0 || !recipient) return;

    const failure = await onSave({
      ...draft,
      ...recipient,
      message: draft.message.trim(),
      senderName: draft.isAnonymous ? "" : draft.senderName.trim(),
    });
    if (failure?.code !== "validation-rejected") return;

    const rejectedFields: GiftDraftErrors = {};
    for (const field of Object.keys(backendFields) as GiftDraftField[]) {
      if (
        failure.fields.includes(backendFields[field]) ||
        (failure.fields.includes("recipient") && backendFields[field].startsWith("recipient."))
      ) {
        rejectedFields[field] = "invalidField";
      }
    }
    setFieldErrors(rejectedFields);
  };

  return (
    <form className="mt-5 border-t border-gray-200 pt-5" noValidate onSubmit={handleSubmit}>
      <fieldset disabled={busy}>
        <legend className="text-h4 font-bold text-gray-1000">{t("recipientTitle")}</legend>
        <div className="mt-4">
          <GiftRecipientFields
            feedbackMessages={[t("required"), t("invalidField")]}
            busy={busy}
            copy={{
              name: t("name"),
              phone: t("phone"),
              city: t("city"),
              district: t("district"),
              streetDetails: t("streetDetails"),
              selectCity: t("selectCity"),
              cityDialog: {
                title: t("cityDialog.title"),
                description: t("cityDialog.description"),
                loading: t("cityDialog.loading"),
                empty: t("cityDialog.empty"),
                unavailable: t("cityDialog.unavailable"),
                close: t("cityDialog.close"),
                searchLabel: t("cityDialog.searchLabel"),
                searchPlaceholder: t("cityDialog.searchPlaceholder"),
                searchNoResults: t("cityDialog.searchNoResults"),
              },
            }}
            draft={draft}
            errors={fieldErrors}
            locale={locale}
            onChange={updateRecipientDraft}
          />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {!draft.isAnonymous ? <div className="sm:col-span-2"><InputField
            id={`${id}-sender`} name="giftSenderName" label={t("senderName")}
            autoComplete="given-name" maxLength={30} value={draft.senderName}
            feedbackMessages={[t("senderLength"), t("invalidField")]}
            error={fieldErrors.senderName} onChange={event => updateDraft("senderName", event.target.value)}
          /></div> : null}
          <div className="sm:col-span-2">
            <InputField
              feedbackMessages={[t("cardLength"), t("invalidField")]}
              id={`${id}-message`}
              name="giftMessage"
              label={t("message")}
              autoComplete="off"
              maxLength={150}
              value={draft.message}
              error={fieldErrors.message}
              onChange={(event) => updateDraft("message", event.target.value)}
            />
            <p className="mt-1 type-caption text-gray-500" aria-live="polite">{draft.message.length} / 150</p>
          </div>

          <div className="rounded-md border border-gray-200 p-4 sm:col-span-2">
            <div className="flex items-center justify-between gap-4">
              <div>
                <label htmlFor={`${id}-anonymous`} className="type-body font-medium text-gray-1000">
                  {t("isAnonymous")}
                </label>
                <p className="mt-0.5 type-caption text-gray-500">{t("anonymousDescription")}</p>
              </div>
              <Switch
                id={`${id}-anonymous`}
                checked={draft.isAnonymous}
                aria-invalid={Boolean(fieldErrors.isAnonymous) || undefined}
                aria-describedby={fieldErrors.isAnonymous ? `${id}-anonymous-error` : undefined}
                onCheckedChange={(isAnonymous) => updateDraft("isAnonymous", isAnonymous)}
              />
            </div>
            <FieldFeedback id={`${id}-anonymous-error`} className="mt-1.5" reserve={[t("invalidField")]}>
                {fieldErrors.isAnonymous}
              </FieldFeedback>
          </div>
          <div className="rounded-md border border-gray-200 p-4 sm:col-span-2">
            <div className="flex items-center justify-between gap-4"><label htmlFor={`${id}-hide-price`} className="type-body font-medium text-gray-1000">{t("hidePrice")}</label>
              <Switch id={`${id}-hide-price`} checked={draft.hidePrice} onCheckedChange={hidePrice => updateDraft("hidePrice", hidePrice)} /></div>
          </div>
        </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="submit" loading={busy} loadingLabel={t("saving")}>
            {t("save")}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t("cancel")}
          </Button>
        </div>
      </fieldset>

    </form>
  );
}

export function CartGift({
  accountFirstName = "",
  cityTransitionLocked,
  gift,
  locale,
}: {
  accountFirstName?: string;
  cityTransitionLocked: boolean;
  gift: CartSnapshot["gift"];
  locale: Locale;
}) {
  const t = useTranslations("Common.cartPage.gift");
  const id = useId();
  const queryClient = useQueryClient();
  const mutationInFlight = useRef(false);
  const [editing, setEditing] = useState<GiftEditingMode | null>(null);
  const [error, setError] = useState<CartGiftError | null>(null);

  const mutation = useMutation({
    mutationKey: cartMutationKey,
    scope: cartMutationScope,
    mutationFn: (input: UpdateCartGiftInput) => updateCartGift(input, locale),
    retry: false,
    onMutate: () => queryClient.cancelQueries({ queryKey: currentCartQueryKeyRoot }),
  });

  const runMutation = async (input: UpdateCartGiftInput): Promise<CartGiftError | null> => {
    if (cityTransitionLocked || mutationInFlight.current) return null;
    mutationInFlight.current = true;
    setError(null);
    const recommendationTransition = beginRecommendationTransition(queryClient);
    try {
      await recommendationTransition.ready;
      const result = await mutation.mutateAsync(input);
      if (!result.ok) {
        setError(result.error);
        return result.error;
      }

      // Stop any focus-triggered read that started while the PUT was pending.
      await queryClient.cancelQueries({ queryKey: currentCartQueryKeyRoot });
      setCurrentCartQueryData(queryClient, locale, result.cart);
      setEditing(null);
      return null;
    } catch {
      const failure: CartGiftError = { code: "service-unavailable" };
      setError(failure);
      return failure;
    } finally {
      recommendationTransition.finish();
      mutationInFlight.current = false;
    }
  };

  const checked = gift.isGift || editing === "new";
  const busy = mutation.isPending;
  const writeDisabled = busy || cityTransitionLocked;

  return (
    <section
      aria-labelledby={`${id}-title`}
      aria-busy={busy}
      className="mt-6 rounded-lg border border-gray-200 bg-gray-0 p-4 sm:p-5"
    >
      <h2 id={`${id}-title`} className="text-h3 font-bold text-gray-1000">
        {t("title")}
      </h2>
      <p id={`${id}-description`} className="mt-1 type-body-sm text-gray-500">
        {t("description")}
      </p>

      <div className="mt-5 flex items-center justify-between gap-4 rounded-md border border-gray-200 p-4">
        <label htmlFor={`${id}-gift`} className="type-body font-medium text-gray-1000">
          {t("sendAsGift")}
        </label>
        <Switch
          id={`${id}-gift`}
          checked={checked}
          disabled={writeDisabled}
          aria-describedby={`${id}-description`}
          onCheckedChange={(enabled) => {
            if (cityTransitionLocked) return;
            if (enabled) {
              setError(null);
              setEditing("new");
              return;
            }
            if (gift.isGift) {
              void runMutation({
                kind: "disable-gift",
                giftWrap: gift.giftWrap,
                isAnonymous: gift.isAnonymous,
                message: gift.message,
                senderName: gift.senderName,
                hidePrice: gift.hidePrice,
              });
              return;
            }
            setEditing(null);
            setError(null);
          }}
        />
      </div>

      <p aria-live="polite" className="mt-2 min-h-5 type-caption text-gray-500">
        {busy ? t("updating") : ""}
      </p>

      {gift.isGift && editing === null ? (
        <GiftSummary
          gift={gift}
          busy={busy}
          onEdit={() => {
            setError(null);
            setEditing("existing");
          }}
        />
      ) : null}

      {editing ? (
        <GiftEditor
          key={editing}
          initialDraft={editing === "new" ? emptyGiftDraft(accountFirstName) : persistedGiftDraft(gift)}
          locale={locale}
          busy={writeDisabled}
          onCancel={() => {
            setEditing(null);
            setError(null);
          }}
          onSave={(draft) => runMutation({
            kind: "recipient",
            giftWrap: gift.giftWrap,
            isAnonymous: draft.isAnonymous,
            message: draft.message || null,
            senderName: draft.isAnonymous ? null : draft.senderName,
            hidePrice: draft.hidePrice,
            recipient: {
              name: draft.name,
              phone: draft.phone,
              cityId: draft.city!.id,
              district: draft.district,
              streetDetails: draft.streetDetails,
            },
          })}
        />
      ) : null}

      <FieldFeedback role="alert" className="mt-4" reserve={[t("validationError"), t("sessionError"), t("serviceError")]}>
          {error ? error.code === "validation-rejected" || error.code === "invalid-input"
            ? t("validationError")
            : error.code === "unauthorized" || error.code === "cart-session-failure"
              ? t("sessionError")
              : t("serviceError") : null}
      </FieldFeedback>
    </section>
  );
}
