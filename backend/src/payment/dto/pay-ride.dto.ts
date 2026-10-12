import { IsEnum } from 'class-validator';
import { PaymentMethod } from '../payment-method.enum';

/**
 * How a completed ride is settled (US-F2, PRD §6.6).
 *
 * The method is the entire body and it is closed: a client cannot send an
 * amount, because the amount is the ride's own final fare and letting a caller
 * name it would be letting them name their price. Cash is always an accepted
 * value, which is what makes it the fallback when TeslaPay is short (E5).
 */
export class PayRideDto {
  @IsEnum(PaymentMethod, {
    message: `method must be one of: ${Object.values(PaymentMethod).join(', ')}`,
  })
  method: PaymentMethod;
}
