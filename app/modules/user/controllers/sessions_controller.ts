import { type HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'

import {
  createUserValidator,
  refreshSessionValidator,
  signInValidator,
} from '#modules/user/validators/users_validator'

import SignInService from '#modules/user/services/sign-in/sign_in_service'
import RefreshSessionService from '#modules/user/services/refresh-session/refresh_session_service'
import SignUpService from '#modules/user/services/sign-up/sign_up_service'

export default class SessionsController {
  async signIn(ctx: HttpContext) {
    const { request, response } = ctx
    const { uid, password } = await request.validateUsing(signInValidator)

    try {
      const service = await app.container.make(SignInService)
      const payload = await service.run({ uid, password, ctx })
      return response.json(payload)
    } catch (error) {
      return response.badRequest({
        errors: [
          {
            message: error instanceof Error ? error.message : String(error),
          },
        ],
      })
    }
  }

  async refresh(ctx: HttpContext) {
    const { request, response } = ctx
    const { refresh_token: refreshToken } = await request.validateUsing(refreshSessionValidator)

    const service = await app.container.make(RefreshSessionService)
    const auth = await service.run({ refreshToken, ctx })

    return response.json({ auth })
  }

  async signUp({ request, response }: HttpContext) {
    const payload = await request.validateUsing(createUserValidator)

    const service = await app.container.make(SignUpService)
    const userWithAuth = await service.run(payload)

    return response.created(userWithAuth)
  }
}
