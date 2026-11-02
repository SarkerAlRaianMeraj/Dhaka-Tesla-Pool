import { estimateFare, BASE_FARE_POYSHA, DISTANCE_CHARGE_PER_KM_POYSHA, POOL_DISCOUNT_DIVISOR } from '../ride/fare';

describe('Fare calculation engine', () => {
  describe('BASE_FARE_POYSHA', () => {
    it('should be 6000 poysha (60 Taka)', () => {
      expect(BASE_FARE_POYSHA).toBe(6_000);
    });
  });

  describe('estimateFare', () => {
    it('should calculate fare for 1 seat, 0 km', () => {
      const result = estimateFare(0);
      expect(result.baseFarePoysha).toBe(6_000);
      expect(result.distanceChargePoysha).toBe(0);
      expect(result.poolDiscountPoysha).toBe(0);
      expect(result.totalPoysha).toBe(6_000);
      expect(result.seatsRequested).toBe(1);
    });

    it('should calculate fare for 1 seat, 3.8 km (Nusrat\'s trip)', () => {
      const result = estimateFare(3.8);
      // distanceCharge = round(1500 * 3.8) = round(5700) = 5700
      // For unpooled: discount = 0
      expect(result.baseFarePoysha).toBe(6_000);
      expect(result.distanceChargePoysha).toBe(5700);
      expect(result.poolDiscountPoysha).toBe(0);
      expect(result.totalPoysha).toBe(11_700); // 6000 + 5700
      expect(result.seatsRequested).toBe(1);
    });

    it('should multiply total by seatsRequested', () => {
      const result = estimateFare(3.8, false, 2);
      expect(result.totalPoysha).toBe(11_700 * 2); // 23400
      expect(result.seatsRequested).toBe(2);
    });

    it('should apply pool discount when pooled=true', () => {
      const result = estimateFare(3.8, true, 1);
      // distanceCharge = 5700
      // poolDiscount = floor(5700 / 5) = 1140
      // perSeat = 6000 + 5700 - 1140 = 10560
      expect(result.poolDiscountPoysha).toBe(1140);
      expect(result.totalPoysha).toBe(10_560); // 6000 + 5700 - 1140
    });
  });
});