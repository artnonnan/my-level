"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { Button, Field, Sheet, inputClass } from "./ui";

export function PinSheet() {
  const s = useStore();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => s.open(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const err = await s.login(pin.trim());
    setBusy(false);
    if (err) {
      setError(err);
      setPin("");
      return;
    }
    close();
  };

  return (
    <Sheet
      onClose={close}
      title="🔒 เข้าโหมดแก้ไข"
      footer={
        <Button variant="gold" className="w-full" disabled={busy || !pin.trim()} onClick={() => void submit()}>
          {busy ? "กำลังตรวจ…" : "เข้าโหมดแก้ไข"}
        </Button>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="PIN">
          <input
            autoFocus
            className={`${inputClass} text-center text-2xl tracking-[0.5em]`}
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={12}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
        {error && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <p className="text-xs text-muted">เครื่องนี้จะจำไว้จนกว่าจะกดออก หรือมีการเปลี่ยน PIN</p>
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  );
}
