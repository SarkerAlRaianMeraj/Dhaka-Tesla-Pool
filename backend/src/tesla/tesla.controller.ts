import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/auth/authenticated-user';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  DriverTripView,
  MyPoolView,
  PoolManifestView,
} from '../pool/pool.types';
import { DriverRatingView } from '../rating/rating.types';
import { RegisterTeslaDto } from './dto/register-tesla.dto';
import { UpdateTeslaAvailabilityDto } from './dto/update-tesla-availability.dto';
import { TeslaService } from './tesla.service';
import { MatchableRideView, MyTeslaView, TeslaView } from './tesla.types';

/**
 * Everything a driver does with the Tesla they offer rides in (FR-D3).
 *
 * Singular `/tesla` rather than `/teslas`, because every route here is about the
 * *caller's own* vehicle: a driver has one (US-D2), there is no browsing a fleet,
 * and no route lets one driver name another's Tesla. The driver is taken from the
 * token throughout, so no body or path can point at somebody else's car.
 *
 * State changes are POSTs to named actions, matching `POST /rides/:id/cancel` and
 * `POST /auth/logout` rather than inventing PATCH where nothing else uses it.
 *
 * Guard order is load-bearing and identical to `RideController`: `JwtAuthGuard`
 * populates `request.user` for `RolesGuard` to read, so reversing them would tell
 * an anonymous caller 403 ("you are the wrong role") instead of 401 ("you are
 * nobody"), which misdescribes the problem and confirms the route exists.
 */
@Controller('tesla')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Driver)
export class TeslaController {
  constructor(private readonly teslaService: TeslaService) {}

  /**
   * Registers the driver's Tesla (FR-D3.1).
   *
   * 201, because a row now exists. A second attempt is 409 rather than a silent
   * success — US-D2 says the Tesla is created once, and quietly updating the old
   * one would let a typo rewrite the plate of a vehicle with history.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  register(
    @Body() registerTeslaDto: RegisterTeslaDto,
    @CurrentUser() driver: AuthenticatedUser,
  ): Promise<TeslaView> {
    return this.teslaService.register(registerTeslaDto, driver.id);
  }

  /**
   * The driver's Tesla, or a `null` one, in an envelope.
   *
   * `GET /tesla/me` rather than `GET /tesla`, because the empty state is real and
   * a driver with no Tesla is not a missing resource — they are a driver who has
   * not got to the form yet.
   *
   * Always 200. The absence travels as `tesla: null` inside the body rather than as
   * a bare `null` return, because Nest renders a returned `null` as an empty
   * response with no `Content-Type`, leaving the client unable to tell "nothing
   * registered" from "no payload arrived". See `MyTeslaView`.
   */
  @Get('me')
  mine(@CurrentUser() driver: AuthenticatedUser): Promise<MyTeslaView> {
    return this.teslaService.findMine(driver.id).then((tesla) => ({ tesla }));
  }

  /**
   * The driver's rating average and count, for the profile on this page (US-T1).
   *
   * Always 200: "nobody has rated you yet" is an ordinary early state, not an
   * error, and it travels as a null average inside the body.
   */
  @Get('rating')
  rating(@CurrentUser() driver: AuthenticatedUser): Promise<DriverRatingView> {
    return this.teslaService.ratingSummary(driver.id);
  }

  /**
   * The driver's completed trips, for the history screen (US-D6, PRD screen D6).
   *
   * Always 200 with an array: "no trips yet" is the D6 empty state, not an error,
   * and an empty list is the honest shape for it. A driver who has not registered a
   * Tesla gets `[]` too, rather than the 404 `GET /tesla/me` avoids for the same
   * reason — the history page is reachable from the navigation before a vehicle
   * exists.
   */
  @Get('trips')
  listTrips(
    @CurrentUser() driver: AuthenticatedUser,
  ): Promise<DriverTripView[]> {
    return this.teslaService.listTrips(driver.id);
  }

  /**
   * Records whether the driver is offering rides (FR-D3.2).
   *
   * 200 not 204: the updated Tesla comes back so the toggle's new position is the
   * server's answer rather than the client's optimistic guess, which is the same
   * reason `POST /rides/:id/cancel` returns the ride.
   */
  @Post('availability')
  @HttpCode(HttpStatus.OK)
  setAvailability(
    @Body() updateTeslaAvailabilityDto: UpdateTeslaAvailabilityDto,
    @CurrentUser() driver: AuthenticatedUser,
  ): Promise<TeslaView> {
    return this.teslaService.setAvailability(
      driver.id,
      updateTeslaAvailabilityDto.availability,
    );
  }

  /**
   * Open requests the driver's Tesla could serve (FR-D3.3, FR-M2).
   *
   * Unfiltered in Phase 3 by design: the matching rule compares two requests and a
   * driver's first request does not exist yet, so every `REQUESTED` ride is
   * potentially the seed of a pool (D27). Phase 4 narrows this same list.
   */
  @Get('requests')
  listMatchable(
    @CurrentUser() driver: AuthenticatedUser,
  ): Promise<MatchableRideView[]> {
    return this.teslaService.listMatchableRides(driver.id);
  }

  /**
   * Accepts a request onto the driver's Tesla (FR-D4, US-D4, PRD §5.3).
   *
   * 201, because a pool membership now exists. The body is the manifest so the
   * driver sees who is aboard immediately; the passenger's own screen is updated
   * by their next read, exactly as the feed's next read reflects the seat gone.
   */
  @Post('requests/:rideId/accept')
  @HttpCode(HttpStatus.CREATED)
  accept(
    @Param('rideId', new ParseUUIDPipe()) rideId: string,
    @CurrentUser() driver: AuthenticatedUser,
  ): Promise<PoolManifestView> {
    return this.teslaService.accept(rideId, driver.id);
  }

  /**
   * The driver's manifest of who is aboard (PRD D4).
   *
   * Always 200: no open pool is the ordinary "no passengers yet" state, and it
   * travels as `pool: null` rather than a 404 (D28).
   */
  @Get('pool')
  pool(@CurrentUser() driver: AuthenticatedUser): Promise<MyPoolView> {
    return this.teslaService.getPool(driver.id);
  }

  /**
   * Marks the driver as arrived for the active pool (US-D5).
   *
   * Transitions all members of the driver's open pool from ACCEPTED to
   * DRIVER_ARRIVED, timestamps each in history, and returns the manifest.
   */
  @Post('pool/arrive')
  @HttpCode(HttpStatus.OK)
  arrive(@CurrentUser() driver: AuthenticatedUser): Promise<PoolManifestView> {
    return this.teslaService.arrive(driver.id);
  }

  /**
   * Starts the pooled trip (US-D5).
   *
   * At STARTED, final fares are confirmed with the sharing discount applied
   * (PRD §6.2). Transitions members to STARTED, finalizes fares, and records
   * history for every member.
   */
  @Post('pool/start')
  @HttpCode(HttpStatus.OK)
  start(@CurrentUser() driver: AuthenticatedUser): Promise<PoolManifestView> {
    return this.teslaService.start(driver.id);
  }

  /**
   * Completes the pooled trip (US-D5).
   *
   * Transitions all members to COMPLETED, records history, and returns the
   * manifest.
   */
  @Post('pool/complete')
  @HttpCode(HttpStatus.OK)
  complete(
    @CurrentUser() driver: AuthenticatedUser,
  ): Promise<PoolManifestView> {
    return this.teslaService.complete(driver.id);
  }

  /**
   * Drops one passenger from the driver's trip (PRD §5.2 E4).
   *
   * Their ride returns to `REQUESTED` with the seats, and the trip carries on with
   * whoever is left; releasing the last passenger closes the pool. Either way the
   * response is the manifest as it now stands — `pool: null` once that was the last
   * rider, because the driver holds no pool a moment later.
   */
  @Post('pool/members/:membershipId/cancel')
  @HttpCode(HttpStatus.OK)
  cancelMember(
    @CurrentUser() driver: AuthenticatedUser,
    @Param('membershipId', new ParseUUIDPipe()) membershipId: string,
  ): Promise<MyPoolView> {
    return this.teslaService.cancelMember(driver.id, membershipId);
  }
}
