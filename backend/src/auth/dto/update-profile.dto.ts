import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

/**
 * A partial update of the caller's own profile (the `/profile` screen).
 *
 * Every field is optional, because this is one endpoint for the whole form and a
 * client that only wants to change the address should not have to resend a name
 * and an email it is not touching. What the body cannot contain is who the update
 * applies to: there is no `id`, so a caller can only ever edit their own row.
 *
 * `mobileNumber` and `address` accept `null` to *clear* a value that was set — an
 * empty string from a form and "remove what is there" are the same intent, and a
 * field with no way to become empty again is a field a person cannot fully own.
 * `@IsOptional()` skips every validator for a missing or `null` value, so `null`
 * passes without also having to satisfy the length or pattern rules.
 *
 * The mobile pattern is deliberately loose: a leading `+`, digits, spaces, dashes
 * and parentheses, bounded to the column's 20 characters. Over-tightening it to a
 * single national format would reject valid international numbers for no gain,
 * and the field is a display detail rather than one any feature branches on.
 */
export class UpdateProfileDto {
  @IsOptional()
  @IsString({ message: 'name must be a string' })
  @Length(2, 120, { message: 'name must be 2-120 characters' })
  name?: string;

  @IsOptional()
  @IsEmail({}, { message: 'email must be a valid address' })
  @MaxLength(180)
  email?: string;

  @IsOptional()
  @IsString({ message: 'mobileNumber must be a string' })
  @MaxLength(20, { message: 'mobileNumber cannot exceed 20 characters' })
  @Matches(/^\+?[0-9][0-9\s()-]{4,19}$/, {
    message: 'mobileNumber must be a valid phone number',
  })
  mobileNumber?: string | null;

  @IsOptional()
  @IsString({ message: 'address must be a string' })
  @MaxLength(255, { message: 'address cannot exceed 255 characters' })
  address?: string | null;
}
