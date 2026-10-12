import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PoolMembership } from '../pool/pool-membership.entity';
import { Ride } from '../ride/ride.entity';
import { Rating } from './rating.entity';
import { RatingService } from './rating.service';

/**
 * Phase 6: records one driver rating per completed ride and aggregates a
 * driver's ratings for their profile (US-T1).
 *
 * No controller of its own: rating a ride is a passenger action on a ride, so it
 * lives with the other ride routes, and the driver's own summary lives with the
 * other driver routes. This module exports the service both reach.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Rating, Ride, PoolMembership])],
  providers: [RatingService],
  exports: [RatingService],
})
export class RatingModule {}
