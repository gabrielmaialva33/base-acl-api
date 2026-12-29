import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'

import User from '#modules/user/models/user'
import Role from '#modules/role/models/role'
import Permission from '#modules/permission/models/permission'
import IRole from '#modules/role/interfaces/role_interface'
import IPermission from '#modules/permission/interfaces/permission_interface'

async function createUserWithRole(slug: IRole.Slugs, username: string) {
  const role = await Role.firstOrCreate({ slug }, { name: slug, slug })
  const user = await User.create({
    full_name: username,
    email: `${username}@example.com`,
    username,
    password: 'password123',
  })
  await user.related('roles').sync([role.id])

  return { user, role }
}

async function roleSlugs(user: User) {
  const roles = await user.related('roles').query()
  return roles.map((role) => role.slug as string)
}

test.group('Privilege escalation', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('should not let an admin grant the {$self} role')
    .with([IRole.Slugs.ROOT, IRole.Slugs.ADMIN])
    .run(async ({ client, assert }, slug) => {
      const { user: admin } = await createUserWithRole(IRole.Slugs.ADMIN, 'grantingadmin')
      const { user: target } = await createUserWithRole(IRole.Slugs.USER, 'promoted')
      const role = await Role.firstOrCreate({ slug }, { name: slug, slug })

      const response = await client
        .put('/api/v1/admin/roles/attach')
        .json({ user_id: target.id, role_ids: [role.id] })
        .loginAs(admin)

      response.assertStatus(403)
      assert.deepEqual(await roleSlugs(target), [IRole.Slugs.USER])
    })

  test('should not let an admin become root', async ({ client, assert }) => {
    const { user: admin } = await createUserWithRole(IRole.Slugs.ADMIN, 'selfadmin')
    const { role: rootRole } = await createUserWithRole(IRole.Slugs.ROOT, 'anyroot')

    const response = await client
      .put('/api/v1/admin/roles/attach')
      .json({ user_id: admin.id, role_ids: [rootRole.id] })
      .loginAs(admin)

    response.assertStatus(403)
    assert.deepEqual(await roleSlugs(admin), [IRole.Slugs.ADMIN])
  })

  test('should not let an admin replace the roles of a {$self} user')
    .with([IRole.Slugs.ROOT, IRole.Slugs.ADMIN])
    .run(async ({ client, assert }, slug) => {
      const { user: admin } = await createUserWithRole(IRole.Slugs.ADMIN, 'demotingadmin')
      const { user: target } = await createUserWithRole(slug, 'demoted')
      const { role: userRole } = await createUserWithRole(IRole.Slugs.USER, 'anyuser')

      const response = await client
        .put('/api/v1/admin/roles/attach')
        .json({ user_id: target.id, role_ids: [userRole.id] })
        .loginAs(admin)

      response.assertStatus(403)
      assert.deepEqual(await roleSlugs(target), [slug])
    })

  test('should let root grant the admin role', async ({ client, assert }) => {
    const { user: root } = await createUserWithRole(IRole.Slugs.ROOT, 'grantingroot')
    const { user: target } = await createUserWithRole(IRole.Slugs.USER, 'newadmin')
    const { role: adminRole } = await createUserWithRole(IRole.Slugs.ADMIN, 'anyadmin')

    const response = await client
      .put('/api/v1/admin/roles/attach')
      .json({ user_id: target.id, role_ids: [adminRole.id] })
      .loginAs(root)

    response.assertStatus(200)
    assert.deepEqual(await roleSlugs(target), [IRole.Slugs.ADMIN])
  })

  test('should not let an admin take over a root account', async ({ client, assert }) => {
    const { user: admin, role } = await createUserWithRole(IRole.Slugs.ADMIN, 'takeoveradmin')
    const { user: root } = await createUserWithRole(IRole.Slugs.ROOT, 'victimroot')
    const permission = await Permission.firstOrCreate(
      { resource: IPermission.Resources.USERS, action: IPermission.Actions.UPDATE },
      { name: 'users.update' }
    )
    await role.related('permissions').sync([permission.id])

    const response = await client
      .put(`/api/v1/users/${root.id}`)
      .json({ password: 'hijacked123', password_confirmation: 'hijacked123' })
      .loginAs(admin)

    response.assertStatus(403)
    const stillValid = await User.verifyCredentials(root.email, 'password123')
    assert.equal(stillValid.id, root.id)
  })
  test('should apply the ownership rule when a {actor} deletes a {target} account')
    .with([
      { actor: IRole.Slugs.ADMIN, target: IRole.Slugs.ROOT, status: 403 },
      { actor: IRole.Slugs.EDITOR, target: IRole.Slugs.USER, status: 403 },
      { actor: IRole.Slugs.ROOT, target: IRole.Slugs.ROOT, status: 204 },
      { actor: IRole.Slugs.ADMIN, target: IRole.Slugs.USER, status: 204 },
    ])
    .run(async ({ client, assert }, { actor, target, status }) => {
      const { user, role } = await createUserWithRole(actor, 'deleter')
      const { user: victim } = await createUserWithRole(target, 'deleted')
      const permission = await Permission.firstOrCreate(
        { resource: IPermission.Resources.USERS, action: IPermission.Actions.DELETE },
        { name: 'users.delete' }
      )
      await role.related('permissions').sync([permission.id])

      const response = await client.delete(`/api/v1/users/${victim.id}`).loginAs(user)

      response.assertStatus(status)
      assert.equal((await User.find(victim.id)) === null, status === 204)
    })
})
