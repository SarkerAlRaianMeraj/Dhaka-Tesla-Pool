import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthCoreModule } from '../common/auth/auth-core.module';
import { Ride } from '../ride/ride.entity';
import { User } from '../user/user.entity';
import { Payment } from './payment.entity';
import { PaymentService } from './payment.service';
import { WalletController } from './wallet.controller';

/**
 * Phase 6: settles completed rides by Cash or TeslaPay and owns the simulated
 * wallet (FR-F3).
 *
 * `RideModule` imports this module for `PaymentService`, which is how the pay
 * route reaches a ride and how a ride read embeds its settlement. `Ride` and
 * `User` are registered here because settling reads the ride's final fare and
 * writes the payer's balance; `AuthCoreModule` supplies the guards the wallet
 * controller composes.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Payment, Ride, User]), AuthCoreModule],
  controllers: [WalletController],
  providers: [PaymentService],
  exports: [PaymentService],
})
export class PaymentModule {}
