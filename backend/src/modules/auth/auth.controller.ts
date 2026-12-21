import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { Public } from '../../common/decorators/public.decorator.js';
import { UserId } from '../../common/decorators/user-id.decorator.js';
import appConfig from '../../config/app.config.js';
import jwtConfig from '../../config/jwt.config.js';
import { AuthService, type AuthResult } from './auth.service.js';
import { AuthResponseDto } from './dto/auth-response.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

export const REFRESH_COOKIE = 'refresh_token';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
    @Inject(jwtConfig.KEY) private readonly jwt: ConfigType<typeof jwtConfig>,
  ) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Create an account (sets the refresh cookie)' })
  @ApiConflictResponse({ description: 'Email already registered' })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    return this.send(res, await this.auth.register(dto));
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in (sets the refresh cookie)' })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    return this.send(res, await this.auth.login(dto));
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'New access token from the refresh cookie (rotates it)',
  })
  @ApiUnauthorizedResponse({
    description: 'Missing, invalid, expired or reused',
  })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!raw) throw new UnauthorizedException('No refresh token');
    try {
      return this.send(res, await this.auth.refresh(raw));
    } catch (err) {
      // A dead token is useless to the browser: drop it.
      res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
      throw err;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Log out this device' })
  @ApiNoContentResponse({
    description: 'Logged out (also when already logged out)',
  })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    try {
      if (raw) await this.auth.logout(raw);
    } finally {
      // Clear the cookie even if revoking failed.
      res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
    }
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Log out every device (needs a valid access token)',
  })
  async logoutAll(
    @UserId() userId: number,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logoutAll(userId);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  /** Puts the refresh token in the cookie and returns only the body. */
  private send(res: Response, result: AuthResult): AuthResponseDto {
    res.cookie(REFRESH_COOKIE, result.refreshToken, {
      ...this.cookieOptions(),
      maxAge: this.jwt.refreshExpiresInSeconds * 1000,
    });
    return result.body;
  }

  // clearCookie only works with the same path (and flags) the cookie was set with.
  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true, // JavaScript cannot read it, so XSS cannot steal it
      secure: this.app.env === 'production', // HTTPS only; browsers allow http on localhost
      sameSite: 'strict', // not sent on requests started by other sites (CSRF)
      path: '/auth', // only sent to /auth/*, not on every API call
    };
  }
}
