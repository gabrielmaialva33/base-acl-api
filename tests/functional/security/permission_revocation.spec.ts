import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type { ApiClient } from '@japa/api-client'
import redis from '@adonisjs/redis/services/main'
import testUtils from '@adonisjs/core/services/test_utils'

import User from '#modules/user/models/user'
import Role from '#modules/role/models/role'
import Permission from '#modules/permission/models/permission'
import IRole from '#modules/role/interfaces/role_interface'
import IPermission from '#modules/permission/interfaces/permission_interface'

async function setup() {
  const [rootRole, editorRole, userRole] = await Promise.all(
    [IRole.Slugs.ROOT, IRole.Slugs.EDITOR, IRole.Slugs.USER].map((slug) =>
      Role.firstOrCreate({ slug }, { name: slug, slug })
    )
  )
  const list = await Permission.firstOrCreate(
    { resource: IPermission.Resources.USERS, action: IPermission.Actions.LIST },
    { name: 'users.list' }
  )
  const manage = await Permission.firstOrCreate(
    { resource: IPermission.Resources.PERMISSIONS, action: IPermission.Actions.UPDATE },
    { name: 'permissions.update' }
  )

  // Only the grants made by each test give access to GET /users
  await rootRole.related('permissions').sync([manage.id])
  await Promise.all([editorRole, userRole].map((role) => role.related('permissions').sync([])))
  const guestRole = await Role.findBy('slug', IRole.Slugs.GUEST)
  await guestRole?.related('permissions').sync([])

  const [root, user] = await Promise.all(
    ['revokingroot', 'revoked'].map((username) =>
      User.create({
        full_name: username,
        email: `${username}@example.com`,
        username,
        password: 'password123',
      })
    )
  )
  await root.related('roles').sync([rootRole.id])
  await user.related('roles').sync([editorRole.id])

  return { root, user, editorRole, userRole, list }
}

async function assertAccess(client: ApiClient, user: User, status: number) {
  const response = await client.get('/api/v1/users').loginAs(user)
  response.assertStatus(status)
}

test.group('Permission revocation', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('should apply a role permission {action} at once')
    .with([{ action: 'sync' }, { action: 'detach' }])
    .run(async ({ client }, { action }) => {
      const { root, user, editorRole, list } = await setup()
      await editorRole.related('permissions').sync([list.id])
      await assertAccess(client, user, 200)

      const response = await client
        .put(`/api/v1/admin/roles/permissions/${action}`)
        .json({ role_id: editorRole.id, permission_ids: action === 'sync' ? [] : [list.id] })
        .loginAs(root)
      response.assertStatus(200)

      await assertAccess(client, user, 403)
    })

  test('should reach users that inherit the permission', async ({ client }) => {
    const { root, user, userRole, list } = await setup()
    await userRole.related('permissions').sync([list.id])
    await assertAccess(client, user, 200)

    const response = await client
      .put('/api/v1/admin/roles/permissions/detach')
      .json({ role_id: userRole.id, permission_ids: [list.id] })
      .loginAs(root)
    response.assertStatus(200)

    await assertAccess(client, user, 403)
  })

  test('should apply a direct permission removal at once', async ({ client }) => {
    const { root, user, list } = await setup()
    await user.related('permissions').sync({ [list.id]: { granted: true } })
    await assertAccess(client, user, 200)

    const response = await client
      .put('/api/v1/admin/users/permissions/sync')
      .json({ user_id: user.id, permissions: [{ permission_id: list.id, granted: false }] })
      .loginAs(root)
    response.assertStatus(200)

    await assertAccess(client, user, 403)
  })

  test('should apply a role change at once', async ({ client }) => {
    const { root, user, editorRole, userRole, list } = await setup()
    await editorRole.related('permissions').sync([list.id])
    await assertAccess(client, user, 200)

    const response = await client
      .put('/api/v1/admin/roles/attach')
      .json({ user_id: user.id, role_ids: [userRole.id] })
      .loginAs(root)
    response.assertStatus(200)

    await assertAccess(client, user, 403)
  })

  test('should not cache a temporary permission past its expiration', async ({
    client,
    assert,
  }) => {
    const { user, list } = await setup()
    await user.related('permissions').sync({
      [list.id]: { granted: true, expires_at: DateTime.now().plus({ seconds: 60 }).toSQL() },
    })
    await assertAccess(client, user, 200)

    const ttl = await redis.ttl(`acl:permissions:user:${user.id}`)
    assert.isAbove(ttl, 0)
    assert.isAtMost(ttl, 60)
  })
})
