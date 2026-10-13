import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { parseDurationSeconds } from '../config/duration';
import { User } from '../user/user.entity';
import {
  AuthUserView,
  RegisteredUserView,
  TokenClaims,
  toAuthUserView,
} from './auth.types';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { PasswordService } from './password.service';

/**
 * Trims a profile text field and reads "only whitespace" as "no value".
 *
 * A form cannot tell the difference between a field that was cleared and one that
 * was never touched, so both arrive as an empty string; storing that would leave a
 * value that renders as blank but is not `null`, and a later check for "has this
 * been set?" would be wrong. `null` is the single representation of "not set".
 */
const normalizeOptionalText = (value: string | null): string | null => {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
};

@Injectable()
export class AuthService {
  private readonly tokenLifetimeSeconds: number;

  constructor(
    @InjectRepository(User) private readonly usersRepository: Repository<User>,
    private readonly passwordService: PasswordService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    // The login response reports the same lifetime the token was signed with, so
    // a client never has to guess when to refresh.
    this.tokenLifetimeSeconds = parseDurationSeconds(
      this.configService.getOrThrow<string>('jwt.expiresIn'),
    );
  }

  async registerUser(
    createUserDto: CreateUserDto,
  ): Promise<RegisteredUserView> {
    const email = createUserDto.email.trim().toLowerCase();
    if (await this.usersRepository.findOne({ where: { email } })) {
      // The check plus the unique index is deliberate: the index is what actually
      // guarantees uniqueness, this only exists to return a clean 409 instead of a
      // driver error when two people register in the same instant.
      throw new ConflictException('An account with this email already exists');
    }

    const user = this.usersRepository.create({
      name: createUserDto.name.trim(),
      email,
      role: createUserDto.role,
      passwordHash: await this.passwordService.hash(createUserDto.password),
      teslaPayBalancePoysha: 0,
    });
    const saved = await this.usersRepository.save(user);

    return {
      message: 'Account created. You can sign in now.',
      user: toAuthUserView(saved),
    };
  }

  /** Verifies the credentials and returns the signed token; the controller puts
   * it in an httpOnly cookie rather than in the response body (D15). */
  async login(
    loginDto: LoginDto,
  ): Promise<{ token: string; user: AuthUserView }> {
    const email = loginDto.email.trim().toLowerCase();
    // `passwordHash` is `select: false` on the entity, so it has to be requested
    // explicitly. This is the only query in the app that reads that column.
    const user = await this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();

    // One message for "no such account" and "wrong password" alike: telling them
    // apart would confirm which addresses are registered.
    const valid = user
      ? await this.passwordService.verify(loginDto.password, user.passwordHash)
      : false;
    if (!user || !valid) {
      throw new UnauthorizedException('Email or password is incorrect');
    }

    return {
      token: await this.signToken(user),
      user: toAuthUserView(user),
    };
  }

  /** Re-reads the caller from the database instead of echoing the JWT back, so a
   * changed name or TeslaPay balance shows up immediately (NFR-1). */
  async getProfileByUserId(userId: string): Promise<AuthUserView> {
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Account no longer exists');
    }
    return toAuthUserView(user);
  }

  getTokenLifetimeSeconds(): number {
    return this.tokenLifetimeSeconds;
  }

  /**
   * Updates the caller's own profile and mints a fresh token for it.
   *
   * The token is re-issued because `name` and `email` are signed into the JWT: after
   * a rename or an email change the old cookie would still verify but would describe
   * the previous identity, and the next request that read the claim would disagree
   * with the row. Signing again keeps the two in step without a token-version
   * scheme, which this single-session demo does not have (D38).
   *
   * The email uniqueness check mirrors `registerUser`: the unique index is what
   * actually guarantees it, and this pre-check exists only to return a clean 409
   * instead of letting two changes race into a driver error.
   */
  async updateProfile(
    userId: string,
    updateProfileDto: UpdateProfileDto,
  ): Promise<{ token: string; user: AuthUserView }> {
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Account no longer exists');
    }

    if (updateProfileDto.name !== undefined) {
      user.name = updateProfileDto.name.trim();
    }

    if (updateProfileDto.email !== undefined) {
      const email = updateProfileDto.email.trim().toLowerCase();
      if (email !== user.email) {
        if (await this.usersRepository.findOne({ where: { email } })) {
          throw new ConflictException(
            'An account with this email already exists',
          );
        }
        user.email = email;
      }
    }

    if (updateProfileDto.mobileNumber !== undefined) {
      user.mobileNumber = normalizeOptionalText(updateProfileDto.mobileNumber);
    }

    if (updateProfileDto.address !== undefined) {
      user.address = normalizeOptionalText(updateProfileDto.address);
    }

    const saved = await this.usersRepository.save(user);
    return { token: await this.signToken(saved), user: toAuthUserView(saved) };
  }

  /**
   * Changes the caller's password after re-checking the current one.
   *
   * No session is revoked (D38): the JWT is stateless and carries no version, so an
   * already-issued cookie stays valid until it expires. Adding revocation would mean
   * a `token_version` column, a claim, and a guard check — real work for a demo whose
   * sessions are single-device and short-lived — so the trade-off is recorded rather
   * than silently skipped.
   */
  async changePassword(
    userId: string,
    changePasswordDto: ChangePasswordDto,
  ): Promise<void> {
    // `passwordHash` is `select: false`, so it has to be requested explicitly — the
    // same reason `login` uses a query builder rather than `findOne`.
    const user = await this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!user) {
      throw new NotFoundException('Account no longer exists');
    }

    const valid = await this.passwordService.verify(
      changePasswordDto.currentPassword,
      user.passwordHash,
    );
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    user.passwordHash = await this.passwordService.hash(
      changePasswordDto.newPassword,
    );
    await this.usersRepository.save(user);
  }

  /** True in production only, so the cookie is not sent over plain HTTP in
   * development where the app runs on localhost. */
  isSecureCookie(): boolean {
    return this.configService.get<string>('app.env') === 'production';
  }

  private async signToken(user: User): Promise<string> {
    const claims: TokenClaims = {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };
    return this.jwtService.signAsync(claims);
  }
}
