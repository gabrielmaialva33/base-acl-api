import { createHmac, randomUUID } from 'node:crypto'

import { inject } from '@adonisjs/core'

import env from '#start/env'
import type User from '#modules/user/models/user'
import { type BaseJwtContent, type JwtTokenType } from '#auth/guards/jwt/types'
import JwtService from '#shared/jwt/jwt_service'

export interface JwtContent extends BaseJwtContent {}

export interface RefreshTokenContent extends JwtContent {
  /**
   * Unique id, used to accept each refresh token only once
   */
  jti: string

  /**
   * Fingerprint of the password hash, so that changing the password
   * invalidates the refresh tokens issued before
   */
  fingerprint: string

  /**
   * Expiration, in seconds since the epoch
   */
  exp: number
}

export type GenerateAuthTokensResponse = {
  access_token: string
  refresh_token: string
}

@inject()
export default class JwtAuthTokensService {
  constructor(private jwtService: JwtService) {}

  async run(user: User): Promise<GenerateAuthTokensResponse> {
    const accessToken = await this.generateAccessToken(user)
    const refreshToken = await this.generateRefreshToken(user)

    return { access_token: accessToken, refresh_token: refreshToken }
  }

  /**
   * Returns the content of a refresh token, or null when it is not valid
   */
  async verifyRefreshToken(token: string): Promise<RefreshTokenContent | null> {
    try {
      const content = await this.jwtService.verify(token, env.get('APP_KEY'))
      const isRefreshToken = content?.type === 'refresh' && content.jti && content.fingerprint
      return isRefreshToken ? content : null
    } catch {
      return null
    }
  }

  passwordFingerprint(user: User): string {
    return createHmac('sha256', env.get('APP_KEY')).update(user.password).digest('base64url')
  }

  private generateAccessToken(user: User): Promise<string> {
    return this.sign({ userId: user.id }, 'access', '15m')
  }

  private generateRefreshToken(user: User): Promise<string> {
    const payload = {
      userId: user.id,
      jti: randomUUID(),
      fingerprint: this.passwordFingerprint(user),
    }
    return this.sign(payload, 'refresh', '3d')
  }

  private sign(payload: JwtContent, type: JwtTokenType, expiresIn: string): Promise<string> {
    return this.jwtService.sign({ ...payload, type }, env.get('APP_KEY'), expiresIn)
  }
}
