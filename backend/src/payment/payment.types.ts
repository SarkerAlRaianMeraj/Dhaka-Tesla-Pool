import { PaymentMethod } from './payment-method.enum';

/**
 * One settled fare, as the passenger who paid it sees it (US-F2, screen P5).
 *
 * `amountPoysha` is echoed from the stored payment rather than re-derived from
 * the ride, so a settled amount can never drift from a later fare-rule change
 * (US-F1, US-T3). It is integer poysha like every other amount in the product.
 */
export type PaymentView = {
  method: PaymentMethod;
  amountPoysha: number;
  paidAt: Date;
};

/**
 * The simulated TeslaPay wallet balance (FR-F3).
 *
 * A single integer rather than a transaction list: the wallet exists to answer
 * "can this balance cover this fare, and if not by how much", and a ledger no
 * screen reads would be scope the MVP does not have.
 */
export type WalletView = {
  balancePoysha: number;
};
