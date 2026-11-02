import { 
  BASE_FARE_POYSHA, 
  DISTANCE_CHARGE_PER_KM_POYSHA, 
  POOL_DISCOUNT_DIVISOR, 
  estimateFare 
} from '../ride/fare';

describe('Fare calculation with base 60 Taka', () => {
  describe('fare engine correctness', () => {
    it('should compute base fare correctly', () => {
      expect(BASE_FARE_POYSHA).toBe(6_000);
    });

    it('should compute distance charge correctly', () => {
      // 3.8 km: round(1500 * 3.8) = round(5700) = 5700
      // 2.0 km: round(1500 * 2.0) = 3000
      // 5.3 km: round(1500 * 5.3) = round(7950) = 7950
      expect(estimateFare(3.8).distanceChargePoysha).toBe(5700);
      expect(estimateFare(2.0).distanceChargePoysha).toBe(3000);
      expect(estimateFare(5.3).distanceChargePoysha).toBe(7950);
    });

    it('should apply pool discount when pooled=true', () => {
      // 20% discount on distance charge via integer division
      // floor(5700 / 5) = 1140, floor(3000 / 5) = 600, floor(7950 / 5) = 1590
      expect(estimateFare(3.8, true).poolDiscountPoysha).toBe(1140);
      expect(estimateFare(2.0, true).poolDiscountPoysha).toBe(600);
      expect(estimateFare(5.3, true).poolDiscountPoysha).toBe(1590);
    });

    it('should compute total fare per seat', () => {
      // perSeat = base + charge - discount
      // 3.8km unpooled: 6000 + 5700 - 0 = 11700
      // 3.8km pooled: 6000 + 5700 - 1140 = 10560
      // 2.0km pooled: 6000 + 3000 - 600 = 8400
      // 5.3km pooled: 6000 + 7950 - 1590 = 12360
      expect(estimateFare(3.8, false).totalPoysha).toBe(11_700);
      expect(estimateFare(3.8, true).totalPoysha).toBe(10_560);
      expect(estimateFare(2.0, true).totalPoysha).toBe(8_400);
      expect(estimateFare(5.3, true).totalPoysha).toBe(12_360);
    });

    it('should multiply fare by seatsRequested', () => {
      // 2 seats × pooled fare
      expect(estimateFare(3.8, true, 2).totalPoysha).toBe(10_560 * 2);
      expect(estimateFare(3.8, true, 3).totalPoysha).toBe(10_560 * 3);
    });
  });
});