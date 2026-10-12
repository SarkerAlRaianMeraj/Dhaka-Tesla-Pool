import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/auth/authenticated-user';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TopUpWalletDto } from './dto/top-up-wallet.dto';
import { PaymentService } from './payment.service';
import { WalletView } from './payment.types';

/**
 * The simulated TeslaPay wallet (FR-F3, screen P5).
 *
 * The wallet is the passenger's own: the caller is taken from the token, so no
 * route lets one account read or fund another's balance. There is no real
 * gateway (PRD §9.2), which is why `top-up` is an honest name for what it does
 * rather than being dressed up as a card charge.
 *
 * Guard order matches every other protected controller: `JwtAuthGuard` populates
 * `request.user` for `RolesGuard`, so an anonymous caller is a 401 and not a 403
 * that confirms the route exists.
 */
@Controller('wallet')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Passenger)
export class WalletController {
  constructor(private readonly paymentService: PaymentService) {}

  @Get()
  balance(@CurrentUser() passenger: AuthenticatedUser): Promise<WalletView> {
    return this.paymentService.balance(passenger.id);
  }

  /**
   * 200 not 201: the balance is the resource, and a top-up is an update to it,
   * not the creation of a new thing a client could later fetch.
   */
  @Post('top-up')
  @HttpCode(HttpStatus.OK)
  topUp(
    @Body() topUpWalletDto: TopUpWalletDto,
    @CurrentUser() passenger: AuthenticatedUser,
  ): Promise<WalletView> {
    return this.paymentService.topUp(passenger.id, topUpWalletDto.amountPoysha);
  }
}
