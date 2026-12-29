import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'

import User from '#modules/user/models/user'
import Role from '#modules/role/models/role'
import IRole from '#modules/role/interfaces/role_interface'
import AssignDefaultPermissionsService from '#modules/permission/services/assign-permissions/assign_default_permissions_service'

async function createUserWithRole(slug: IRole.Slugs, username: string) {
  const user = await User.create({
    full_name: username,
    email: `${username}@example.com`,
    username,
    password: 'password123',
  })
  const role = await Role.findByOrFail('slug', slug)
  await user.related('roles').sync([role.id])

  return user
}

test.group('User privacy with the default permissions', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(async () => {
    for (const slug of Object.values(IRole.Slugs)) {
      await Role.firstOrCreate({ slug }, { name: slug, slug })
    }
    const service = await app.container.make(AssignDefaultPermissionsService)
    await service.run()
  })

  test('should keep the {$self} role away from the data of other users')
    .with([IRole.Slugs.EDITOR, IRole.Slugs.USER, IRole.Slugs.GUEST])
    .run(async ({ client }, slug) => {
      const user = await createUserWithRole(slug, 'curious')
      const other = await createUserWithRole(IRole.Slugs.USER, 'private')

      const list = await client.get('/api/v1/users').loginAs(user)
      list.assertStatus(403)

      const another = await client.get(`/api/v1/users/${other.id}`).loginAs(user)
      another.assertStatus(403)

      const self = await client.get(`/api/v1/users/${user.id}`).loginAs(user)
      self.assertStatus(200)
      self.assertBodyContains({ id: user.id })
    })

  test('should let the {$self} role list and read every user')
    .with([IRole.Slugs.ROOT, IRole.Slugs.ADMIN])
    .run(async ({ client }, slug) => {
      const user = await createUserWithRole(slug, 'manager')
      const others = [
        await createUserWithRole(IRole.Slugs.USER, 'regular'),
        await createUserWithRole(IRole.Slugs.ROOT, 'otherroot'),
      ]

      const list = await client.get('/api/v1/users').loginAs(user)
      list.assertStatus(200)

      for (const other of others) {
        const response = await client.get(`/api/v1/users/${other.id}`).loginAs(user)
        response.assertStatus(200)
      }
    })
})
