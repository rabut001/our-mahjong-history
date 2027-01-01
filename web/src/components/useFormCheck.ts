import { useState, type FormEvent } from "react";
import type { FormState } from "@/lib/data/types";

type FieldErrors = FormState["fieldErrors"];

/**
 * 送信の前に入力を確かめ、だめなら送らない。
 * Server Action まで進むと、defaultValue の入力欄は元の値に戻り、入れた文字が消えるため
 */
export function useFormCheck(
  parse: (
    formData: FormData,
  ) => { ok: true } | { ok: false; fieldErrors: FieldErrors },
) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const parsed = parse(new FormData(event.currentTarget));
    setFieldErrors(parsed.ok ? undefined : parsed.fieldErrors);
    if (!parsed.ok) {
      event.preventDefault();
    }
  }

  return { fieldErrors, onSubmit };
}
