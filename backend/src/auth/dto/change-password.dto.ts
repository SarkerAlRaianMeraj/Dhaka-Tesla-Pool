import { IsString, MaxLength, MinLength } from 'class-validator';

/**
 * A password change, which is the one profile edit that must prove the caller is
 * still the account holder rather than someone who found an unlocked session.
 *
 * `currentPassword` is required even though the caller is already authenticated:
 * a borrowed browser can reach the profile screen, and re-entering the existing
 * password is what stops it from being able to lock the real owner out. The new
 * password reuses the sign-up bounds (8-72) so a password that is acceptable at
 * registration is also acceptable here, and bcrypt's 72-byte ceiling is respected
 * on both paths.
 */
export class ChangePasswordDto {
  @IsString()
  @MinLength(1, { message: 'currentPassword is required' })
  @MaxLength(72)
  currentPassword: string;

  @IsString()
  @MinLength(8, { message: 'newPassword must be at least 8 characters' })
  @MaxLength(72, { message: 'newPassword must be at most 72 characters' })
  newPassword: string;
}
