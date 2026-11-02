import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/auth/authenticated-user';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateRideRequestDto } from './dto/create-ride-request.dto';
import { QuoteRideDto } from './dto/quote-ride.dto';
import { RideService } from './ride.service';
import { QuoteView, RideView } from './ride.types';
import { PaymentService } from '../payment/payment.service';
import { PayRideDto } from '../payment/dto/pay-ride.dto';
import { RatingService } from '../rating/rating.service';
import { RateRideDto } from '../rating/dto/rate-ride.dto';

/**
 * Everything a passenger does with a ride they own.
 *
 * The guard is applied to the whole controller rather than per route: not one of
 * these endpoints means anything without knowing who is asking, and an endpoint
 * added later without the decorator would then be public by omission.
 */
@Controller('rides')
// Order is load-bearing: `JwtAuthGuard` populates `request.user`, which is what
// `RolesGuard` then reads. Reversed, an unauthenticated caller would be told 403
// ("you are the wrong role") instead of 401 ("you are nobody"), which both
// misdescribes the problem and confirms that the route exists to a stranger.
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Passenger)
export class RideController {
  constructor(
    private readonly rideService: RideService,
    // Phase 6: settling and rating are passenger actions on a ride, so they live
    // on the ride's routes. Ownership is still verified by the services (the
    // ride is read with `passenger: { id }`), never by the routes themselves.
    private readonly paymentService: PaymentService,
    private readonly ratingService: RatingService,
  ) {}

  /**
   * Prices a journey, persisting nothing (FR-P2.2).
   *
   * 201 is not appropriate here even though this is a POST: nothing was created.
   */
  @Post('quote')
  @HttpCode(HttpStatus.OK)
  quote(@Body() quoteRideDto: QuoteRideDto): Promise<QuoteView> {
    return this.rideService.quote(quoteRideDto);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  createRequest(
    @Body() createRideRequestDto: CreateRideRequestDto,
    @CurrentUser() passenger: AuthenticatedUser,
  ): Promise<RideView> {
    return this.rideService.createRequest(createRideRequestDto, passenger.id);
  }

  @Get()
  listMine(
    @CurrentUser() passenger: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ): Promise<
    | RideView[]
    | {
        items: RideView[];
        total: number;
        page: number;
        limit: number;
      }
  > {
    const pageNum = page ? Math.max(1, parseInt(page, 10) || 1) : undefined;
    const limitNum = limit
      ? Math.min(50, Math.max(1, parseInt(limit, 10) || 20))
      : undefined;
    if (pageNum === undefined && limitNum === undefined) {
      return this.rideService.listMine(passenger.id);
    }
    return this.rideService.listMinePaginated(
      passenger.id,
      pageNum ?? 1,
      limitNum ?? 20,
    );
  }

  /**
   * `:id` is validated as a UUID before the service runs, so a malformed id is a
   * 400 about the format rather than a 404 that suggests the ride might exist.
   */
  @Get(':id')
  findOne(
    @Param('id', new ParseUUIDPipe()) rideId: string,
    @CurrentUser() passenger: AuthenticatedUser,
  ): Promise<RideView> {
    return this.rideService.findOneOwned(rideId, passenger.id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', new ParseUUIDPipe()) rideId: string,
    @CurrentUser() passenger: AuthenticatedUser,
  ): Promise<RideView> {
    return this.rideService.cancel(rideId, passenger.id);
  }

  /**
   * Joins the caller's ride to an open pool on the same route (PRD A2, D7).
   *
   * 201, because a pool membership now exists. The ride comes back with the full
   * history, so the passenger's screen can move straight to "seat reserved".
   */
  @Post(':id/join')
  @HttpCode(HttpStatus.CREATED)
  join(
    @Param('id', new ParseUUIDPipe()) rideId: string,
    @CurrentUser() passenger: AuthenticatedUser,
  ): Promise<RideView> {
    return this.rideService.joinPool(rideId, passenger.id);
  }

  /**
   * Settles the ride by Cash or TeslaPay (US-F2, PRD §6.6, screen P5).
   *
   * The settlement is recorded, then the ride is re-read so this response embeds
   * the payment it just created — the screen never has to guess which method won.
   *
   * A TeslaPay attempt with too small a balance returns 400 with the shortfall
   * named, and Cash remains the fallback the same screen can still choose (E5).
   * An already-paid ride is a 409, because a second settlement would be a second
   * row the unique index forbids.
   */
  @Post(':id/pay')
  @HttpCode(HttpStatus.CREATED)
  async pay(
    @Param('id', new ParseUUIDPipe()) rideId: string,
    @Body() payRideDto: PayRideDto,
    @CurrentUser() passenger: AuthenticatedUser,
  ): Promise<RideView> {
    await this.paymentService.pay(rideId, passenger.id, payRideDto.method);
    return this.rideService.findOneOwned(rideId, passenger.id);
  }

  /**
   * Rates the driver after the completed ride (US-T1, screen P6).
   *
   * 201, because a rating row now exists. The ride is re-read so the response
   * embeds the rating the passenger just gave, turning the screen from a form
   * into an "already rated" state without a second fetch.
   */
  @Post(':id/rate')
  @HttpCode(HttpStatus.CREATED)
  async rate(
    @Param('id', new ParseUUIDPipe()) rideId: string,
    @Body() rateRideDto: RateRideDto,
    @CurrentUser() passenger: AuthenticatedUser,
  ): Promise<RideView> {
    await this.ratingService.rate(rideId, passenger.id, rateRideDto.stars);
    return this.rideService.findOneOwned(rideId, passenger.id);
  }
}
