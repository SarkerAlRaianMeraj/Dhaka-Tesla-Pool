"use client";

import { CreditCard } from "lucide-react";
import { useState, type FormEvent } from "react";
import { FormError, TextInput } from "@/components/form-controls";
import { PrimaryAction } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/apiClient";
import { useAuth } from "@/lib/auth-context";
import { firstIssue, topUpSchema } from "@/lib/schemas";

/** Quick-add amounts, in whole Taka. */
const PRESETS_TAKA = [500, 1000, 2000] as const;

/**
 * "Add money" for the TeslaPay wallet (FR-F3, screen P5).
 *
 * The wallet is a simulated balance with no gateway behind it (PRD §9.2), so a
 * top-up is a single amount and one button, not a card form. It is shared by the
 * dashboard and the profile's wallet card so the two cannot drift into two
 * different ways of funding the same balance.
 *
 * The amount is entered in whole Taka and converted to poysha at submit — the one
 * place the browser touches the money. Whole Taka is deliberate: the API takes an
 * integer number of poysha, and `7.10 * 100` is not reliably 710 in binary
 * floating point, so accepting decimals here would be a rounding bug waiting to
 * be written. The API's ceiling (Tk 100,000) is mirrored in `topUpSchema`.
 */
export const TeslaPayTopUp = () => {
  const { topUp } = useAuth();
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirmedTaka, setConfirmedTaka] = useState<number | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const result = topUpSchema.safeParse({ amountTaka: amount });
    if (!result.success) {
      setError(firstIssue(result.error));
      setConfirmedTaka(null);
      return;
    }

    setError(undefined);
    setConfirmedTaka(null);
    setPending(true);

    try {
      // Taka -> poysha at the edge, so the interface to the API stays integer poysha.
      await topUp(result.data.amountTaka * 100);
      setConfirmedTaka(result.data.amountTaka);
      setAmount("");
    } catch (caught) {
      setError(getErrorMessage(caught, "Could not add money just now."));
    } finally {
      setPending(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <div className="flex flex-wrap gap-2">
        {PRESETS_TAKA.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setAmount(String(preset))}
            className="rounded-full border border-ink/10 bg-paper px-3 py-1.5 font-display text-xs font-semibold text-forest transition hover:border-mint/45 hover:bg-mint/15"
          >
            Tk {preset.toLocaleString("en-US")}
          </button>
        ))}
      </div>

      <TextInput
        label="Amount to add"
        name="amountTaka"
        type="number"
        inputMode="numeric"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        hint="In whole Taka. The balance is simulated — no card is charged."
      />

      <FormError>{error}</FormError>

      {confirmedTaka !== null ? (
        <p role="status" className="text-sm font-medium text-forest">
          Added Tk {confirmedTaka.toLocaleString("en-US")} to your TeslaPay.
        </p>
      ) : null}

      <PrimaryAction type="submit" disabled={pending}>
        <CreditCard size={18} />
        {pending ? "Adding money..." : "Add money"}
      </PrimaryAction>
    </form>
  );
};
