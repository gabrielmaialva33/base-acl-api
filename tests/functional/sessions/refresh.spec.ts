import { test } from '@japa/runner'
import jwt from 'jsonwebtoken'
import type { ApiClient } from '@japa/api-client'
import emitter from '@adonisjs/core/services/emitter'
import mail from '@adonisjs/mail/services/main'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'

import env from '#start/env'
import User from '#modules/user/models/user'

const URL = '/api/v1/sessions/refresh'

async function signIn(client: ApiClient) {
  const user = await User.create({
    full_name: 'Refresh User',
    email: 'refresh@example.com',
    username: 'refreshuser',
    password: 'password123',
  })
  const response = await client
    .post('/api/v1/sessions/sign-in')
    .json({ uid: user.email, password: 'password123' })
  response.assertStatus(200)

  return { user, auth: response.body().auth }
}

test.group('Sessions refresh', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => () => limiter.clear())

  test('should exchange a refresh token for a new pair', async ({ client, assert, cleanup }) => {
    const events = emitter.fake()
    cleanup(() => emitter.restore())
    const { user, auth } = await signIn(client)

    const response = await client.post(URL).json({ refresh_token: auth.refresh_token })

    response.assertStatus(200)
    const renewed = response.body().auth
    assert.properties(renewed, ['access_token', 'refresh_token'])
    assert.notEqual(renewed.refresh_token, auth.refresh_token)
    events.assertEmitted('auth:token_refreshed', ({ data }) => data.user.id === user.id)

    const me = await client.get('/api/v1/me').bearerToken(renewed.access_token)
    me.assertStatus(200)
    const again = await client.post(URL).json({ refresh_token: renewed.refresh_token })
    again.assertStatus(200)
  })

  test('should refresh the session created by the sign-up', async ({ client, cleanup }) => {
    mail.fake()
    cleanup(() => mail.restore())

    const signUp = await client.post('/api/v1/sessions/sign-up').json({
      full_name: 'New User',
      email: 'newrefresh@example.com',
      password: 'password123',
      password_confirmation: 'password123',
    })
    signUp.assertStatus(201)

    const response = await client
      .post(URL)
      .json({ refresh_token: signUp.body().auth.refresh_token })
    response.assertStatus(200)
  })

  test('should accept a refresh token only once', async ({ client, assert }) => {
    const { auth } = await signIn(client)

    const responses = await Promise.all(
      [1, 2, 3].map(() => client.post(URL).json({ refresh_token: auth.refresh_token }))
    )

    assert.deepEqual(responses.map((response) => response.status()).sort(), [200, 401, 401])
  })

  test('should reject the refresh token after a password change', async ({ client }) => {
    const { user, auth } = await signIn(client)
    await user.merge({ password: 'changed123' }).save()

    const response = await client.post(URL).json({ refresh_token: auth.refresh_token })
    response.assertStatus(401)
  })

  test('should reject the refresh token of a deleted user', async ({ client }) => {
    const { user, auth } = await signIn(client)
    await user.merge({ is_deleted: true }).save()

    const response = await client.post(URL).json({ refresh_token: auth.refresh_token })
    response.assertStatus(401)
  })

  test('should reject anything that is not a valid refresh token', async ({ client }) => {
    const { user, auth } = await signIn(client)
    const { iat, exp, ...claims } = jwt.decode(auth.refresh_token) as jwt.JwtPayload

    const invalid = [
      auth.access_token,
      'not-a-token',
      jwt.sign(claims, 'another-secret', { expiresIn: '3d' }),
      jwt.sign(claims, env.get('APP_KEY'), { expiresIn: -1 }),
      jwt.sign({ userId: user.id, type: 'refresh' }, env.get('APP_KEY'), { expiresIn: '3d' }),
    ]

    for (const token of invalid) {
      const response = await client.post(URL).json({ refresh_token: token })
      response.assertStatus(401)
    }

    const missing = await client.post(URL).json({})
    missing.assertStatus(422)
  })
})
