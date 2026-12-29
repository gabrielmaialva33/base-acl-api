import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import redis from '@adonisjs/redis/services/main'

import JwtAuthTokensService, {
  type GenerateAuthTokensResponse,
  type RefreshTokenContent,
} from '#modules/user/services/jwt/jwt_auth_tokens_service'
import UsersRepository from '#modules/user/repositories/users_repository'
import AuthEventService from '#modules/user/services/auth_event_service'
import UnauthorizedException from '#exceptions/unauthorized_exception'

type RefreshSessionRequest = {
  refreshToken: string
  ctx: HttpContext
}

@inject()
export default class RefreshSessionService {
  constructor(
    private usersRepository: UsersRepository,
    private jwtAuthTokensService: JwtAuthTokensService
  ) {}

  async run({ refreshToken, ctx }: RefreshSessionRequest): Promise<GenerateAuthTokensResponse> {
    const content = await this.jwtAuthTokensService.verifyRefreshToken(refreshToken)
    const user = content && (await this.usersRepository.findBy('id', Number(content.userId)))

    if (
      !user ||
      content.fingerprint !== this.jwtAuthTokensService.passwordFingerprint(user) ||
      !(await this.consume(content))
    ) {
      throw new UnauthorizedException(ctx.i18n.t('errors.unauthorized_access'))
    }

    const auth = await this.jwtAuthTokensService.run(user)
    AuthEventService.emitTokenRefreshed(user, ctx, { oldTokenId: content.jti })

    return auth
  }

  /**
   * Mark the token as used until it expires. Returns false when it was used
   * before; NX makes it safe against simultaneous requests.
   */
  private async consume({ jti, exp }: RefreshTokenContent): Promise<boolean> {
    const ttl = Math.max(1, Math.ceil(exp - Date.now() / 1000))
    const result = await redis.set(`auth:refresh:used:${jti}`, '1', 'EX', ttl, 'NX')
    return result === 'OK'
  }
}
