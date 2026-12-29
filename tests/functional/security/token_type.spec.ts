import { test } from '@japa/runner'
import jwt from 'jsonwebtoken'
import testUtils from '@adonisjs/core/services/test_utils'

import env from '#start/env'
import User from '#modules/user/models/user'

test.group('Token types', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('should only accept the access token as a credential', async ({ client }) => {
    await User.create({
      full_name: 'Token User',
      email: 'tokenuser@example.com',
      username: 'tokenuser',
      password: 'password123',
    })

    const signIn = await client
      .post('/api/v1/sessions/sign-in')
      .json({ uid: 'tokenuser@example.com', password: 'password123' })
    signIn.assertStatus(200)
    const { access_token: accessToken, refresh_token: refreshToken } = signIn.body().auth

    const withAccess = await client.get('/api/v1/me').bearerToken(accessToken)
    withAccess.assertStatus(200)

    const withRefresh = await client.get('/api/v1/me').bearerToken(refreshToken)
    withRefresh.assertStatus(401)

    const withRefreshCookie = await client
      .get('/api/v1/me')
      .header('cookie', `token=${refreshToken}`)
    withRefreshCookie.assertStatus(401)
  })

  test('should reject a token without a type', async ({ client }) => {
    const user = await User.create({
      full_name: 'Untyped User',
      email: 'untyped@example.com',
      username: 'untyped',
      password: 'password123',
    })
    const token = jwt.sign({ userId: user.id }, env.get('APP_KEY'), { expiresIn: '3d' })

    const response = await client.get('/api/v1/me').bearerToken(token)
    response.assertStatus(401)
  })
})
