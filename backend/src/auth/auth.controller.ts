import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/auth/authenticated-user';
import { AUTH_THROTTLE } from '../common/throttling';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ACCESS_TOKEN_COOKIE } from './auth.cookie';
import { AuthService } from './auth.service';
import {
  AuthUserView,
  LoginResponseView,
  RegisteredUserView,
} from './auth.types';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Throttle(AUTH_THROTTLE)
  register(@Body() createUserDto: CreateUserDto): Promise<RegisteredUserView> {
    return this.authService.registerUser(createUserDto);
  }

  @Post('login')
  // 200 rather than the 201 a POST returns by default: nothing was created.
  @HttpCode(HttpStatus.OK)
  @Throttle(AUTH_THROTTLE)
  async login(
    @Body() loginDto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponseView> {
    const { token, user } = await this.authService.login(loginDto);

    // The JWT goes into an httpOnly cookie (D15), so script running in the browser
    // cannot read it. `passthrough` keeps Nest in charge of serialising the body
    // while this method still sets the header.
    this.setAuthCookie(response, token);

    return {
      message: 'Signed in.',
      expiresInSeconds: this.authService.getTokenLifetimeSeconds(),
      user,
    };
  }

  @Post('logout')
  // Unauthenticated by design: signing out must succeed even if the token has
  // already expired, otherwise a stale cookie would be stuck in the browser.
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) response: Response): { message: string } {
    response.clearCookie(ACCESS_TOKEN_COOKIE, {
      httpOnly: true,
      sameSite: this.authService.isSecureCookie() ? 'strict' : 'lax',
      secure: this.authService.isSecureCookie(),
      path: '/',
    });
    return { message: 'Signed out.' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMyProfile(@CurrentUser() user: AuthenticatedUser): Promise<AuthUserView> {
    return this.authService.getProfileByUserId(user.id);
  }

  /**
   * Updates the caller's own profile (name, email, mobile, address).
   *
   * 200, because nothing new was created. The refreshed token is put back into the
   * cookie so the signed claims match the saved row (see `AuthService.updateProfile`),
   * and the updated view is returned so the screen can render the server's answer
   * rather than an optimistic copy.
   */
  @Post('profile')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async updateProfile(
    @Body() updateProfileDto: UpdateProfileDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthUserView> {
    const { token, user: view } = await this.authService.updateProfile(
      user.id,
      updateProfileDto,
    );
    this.setAuthCookie(response, token);
    return view;
  }

  /**
   * Changes the caller's password, after re-checking the current one.
   *
   * Throttled with the same budget as sign-in: this endpoint verifies a password
   * with bcrypt, so it is a guessing oracle unless it is rate-limited like one.
   */
  @Post('password')
  @HttpCode(HttpStatus.OK)
  @Throttle(AUTH_THROTTLE)
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @Body() changePasswordDto: ChangePasswordDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ message: string }> {
    await this.authService.changePassword(user.id, changePasswordDto);
    return { message: 'Password changed.' };
  }

  /** One place for the session cookie's flags, shared by sign-in and profile edits. */
  private setAuthCookie(response: Response, token: string): void {
    response.cookie(ACCESS_TOKEN_COOKIE, token, {
      httpOnly: true,
      sameSite: this.authService.isSecureCookie() ? 'strict' : 'lax',
      secure: this.authService.isSecureCookie(),
      maxAge: this.authService.getTokenLifetimeSeconds() * 1000,
      path: '/',
    });
  }
}
