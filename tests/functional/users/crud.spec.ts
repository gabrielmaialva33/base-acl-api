import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#modules/user/models/user'
import Role from '#modules/role/models/role'
import Permission from '#modules/permission/models/permission'
import IRole from '#modules/role/interfaces/role_interface'
import IPermission from '#modules/permission/interfaces/permission_interface'
import db from '@adonisjs/lucid/services/db'

test.group('Users CRUD', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  // Helper function to create and assign permissions to a role
  async function assignPermissions(role: Role, actions: string[]) {
    const permissions = await Promise.all(
      actions.map((action) =>
        Permission.firstOrCreate(
          {
            resource: IPermission.Resources.USERS,
            action: action,
          },
          {
            name: `users.${action}`,
            resource: IPermission.Resources.USERS,
            action: action,
          }
        )
      )
    )
    await role.related('permissions').sync(permissions.map((p) => p.id))
  }

  test('should get user by id', async ({ client }) => {
    const userRole = await Role.firstOrCreate(
      { slug: IRole.Slugs.USER },
      {
        name: 'User',
        slug: IRole.Slugs.USER,
        description: 'Regular user role',
      }
    )

    const authUser = await User.create({
      full_name: 'Auth User',
      email: 'auth@example.com',
      username: 'authuser',
      password: 'password123',
    })

    await db.table('user_roles').insert({
      user_id: authUser.id,
      role_id: userRole.id,
    })

    // Assign read permission to user role
    await assignPermissions(userRole, [IPermission.Actions.READ])

    const targetUser = await User.create({
      full_name: 'Target User',
      email: 'target@example.com',
      username: 'targetuser',
      password: 'password123',
    })

    const response = await client.get(`/api/v1/users/${targetUser.id}`).loginAs(authUser)

    response.assertStatus(200)
    response.assertBodyContains({
      id: targetUser.id,
      email: targetUser.email,
      username: targetUser.username,
      full_name: targetUser.full_name,
    })
  })

  test('should return 404 for non-existent user', async ({ client }) => {
    const userRole = await Role.firstOrCreate(
      { slug: IRole.Slugs.USER },
      {
        name: 'User',
        slug: IRole.Slugs.USER,
        description: 'Regular user role',
      }
    )

    const authUser = await User.create({
      full_name: 'Auth User',
      email: 'auth@example.com',
      username: 'authuser',
      password: 'password123',
    })

    await db.table('user_roles').insert({
      user_id: authUser.id,
      role_id: userRole.id,
    })

    // Assign read permission to user role
    await assignPermissions(userRole, [IPermission.Actions.READ])

    const response = await client.get('/api/v1/users/999999').loginAs(authUser)

    response.assertStatus(404)
    response.assertBodyContains({
      message: 'User not found',
    })
  })

  test('should create new user', async ({ client, assert }) => {
    const userRole = await Role.firstOrCreate(
      { slug: IRole.Slugs.USER },
      {
        name: 'User',
        slug: IRole.Slugs.USER,
        description: 'Regular user role',
      }
    )

    const authUser = await User.create({
      full_name: 'Auth User',
      email: 'auth@example.com',
      username: 'authuser',
      password: 'password123',
    })

    await db.table('user_roles').insert({
      user_id: authUser.id,
      role_id: userRole.id,
    })

    // Assign create permission to user role
    await assignPermissions(userRole, [IPermission.Actions.CREATE])

    const newUserData = {
      full_name: 'New User',
      email: 'newuser@example.com',
      username: 'newuser',
      password: 'password123',
      password_confirmation: 'password123',
    }

    const response = await client.post('/api/v1/users').json(newUserData).loginAs(authUser)

    response.assertStatus(201)
    response.assertBodyContains({
      email: newUserData.email,
      username: newUserData.username,
      full_name: newUserData.full_name,
    })

    const createdUser = await User.findBy('email', newUserData.email)
    assert.isNotNull(createdUser)
  })

  test('should validate user creation data', async ({ client }) => {
    const userRole = await Role.firstOrCreate(
      { slug: IRole.Slugs.USER },
      {
        name: 'User',
        slug: IRole.Slugs.USER,
        description: 'Regular user role',
      }
    )

    const authUser = await User.create({
      full_name: 'Auth User',
      email: 'auth@example.com',
      username: 'authuser',
      password: 'password123',
    })

    await db.table('user_roles').insert({
      user_id: authUser.id,
      role_id: userRole.id,
    })

    // Assign create permission to user role
    await assignPermissions(userRole, [IPermission.Actions.CREATE])

    const response = await client
      .post('/api/v1/users')
      .json({
        full_name: 'New User',
        email: 'invalid-email',
        username: 'nu', // too short
        password: '123', // too short
      })
      .loginAs(authUser)

    response.assertStatus(422)
    response.assertBodyContains({
      errors: [
        {
          field: 'email',
          rule: 'email',
        },
        {
          field: 'username',
          rule: 'minLength',
        },
        {
          field: 'password',
          rule: 'minLength',
        },
      ],
    })
  })

  // Helper function to create a user holding the given role and users.update
  async function createUpdater(slug: IRole.Slugs, username: string) {
    const role = await Role.firstOrCreate({ slug }, { name: slug, slug })
    await assignPermissions(role, [IPermission.Actions.UPDATE])

    const user = await User.create({
      full_name: 'Original Name',
      email: `${username}@example.com`,
      username,
      password: 'password123',
    })
    await user.related('roles').sync([role.id])

    return user
  }

  test('should let a user update their own account', async ({ client, assert }) => {
    const user = await createUpdater(IRole.Slugs.USER, 'selfupdater')

    const response = await client
      .put(`/api/v1/users/${user.id}`)
      .json({
        full_name: 'Updated Name',
        password: 'newpassword123',
        password_confirmation: 'newpassword123',
      })
      .loginAs(user)

    response.assertStatus(200)
    response.assertBodyContains({ id: user.id, full_name: 'Updated Name' })

    const updated = await User.verifyCredentials(user.email, 'newpassword123')
    assert.equal(updated.id, user.id)
  })

  test('should not let the {$self} role update another user')
    .with([IRole.Slugs.USER, IRole.Slugs.EDITOR])
    .run(async ({ client, assert }, slug) => {
      const authUser = await createUpdater(slug, 'attacker')
      const targetUser = await createUpdater(IRole.Slugs.USER, 'victim')

      const response = await client
        .put(`/api/v1/users/${targetUser.id}`)
        .json({
          full_name: 'Hijacked',
          password: 'hijacked123',
          password_confirmation: 'hijacked123',
        })
        .loginAs(authUser)

      response.assertStatus(403)

      await targetUser.refresh()
      assert.equal(targetUser.full_name, 'Original Name')
      const stillValid = await User.verifyCredentials(targetUser.email, 'password123')
      assert.equal(stillValid.id, targetUser.id)
    })

  test('should let the {$self} role update another user')
    .with([IRole.Slugs.ROOT, IRole.Slugs.ADMIN])
    .run(async ({ client, assert }, slug) => {
      const authUser = await createUpdater(slug, 'manager')
      const targetUser = await createUpdater(IRole.Slugs.USER, 'managed')

      const response = await client
        .put(`/api/v1/users/${targetUser.id}`)
        .json({ full_name: 'Updated Name' })
        .loginAs(authUser)

      response.assertStatus(200)

      await targetUser.refresh()
      assert.equal(targetUser.full_name, 'Updated Name')
    })

  test('should not update email or username', async ({ client, assert }) => {
    const user = await createUpdater(IRole.Slugs.USER, 'originaluser')

    const response = await client
      .put(`/api/v1/users/${user.id}`)
      .json({
        email: 'newemail@example.com',
        username: 'newusername',
        full_name: 'Updated User',
      })
      .loginAs(user)

    response.assertStatus(200)

    await user.refresh()
    assert.equal(user.email, 'originaluser@example.com')
    assert.equal(user.username, 'originaluser')
    assert.equal(user.full_name, 'Updated User')
  })

  test('should not expose the email verification token', async ({ client, assert }) => {
    const token = 'secret-verification-token'
    const userRole = await Role.firstOrCreate(
      { slug: IRole.Slugs.USER },
      { name: 'User', slug: IRole.Slugs.USER }
    )
    await assignPermissions(userRole, [IPermission.Actions.READ, IPermission.Actions.LIST])

    const user = await User.create({
      full_name: 'Pending User',
      email: 'pending@example.com',
      username: 'pendinguser',
      password: 'password123',
      metadata: {
        email_verified: false,
        email_verification_token: token,
        email_verification_sent_at: null,
        email_verified_at: null,
      },
    })
    await user.related('roles').sync([userRole.id])

    for (const url of ['/api/v1/me', `/api/v1/users/${user.id}`, '/api/v1/users']) {
      const response = await client.get(url).loginAs(user)
      response.assertStatus(200)
      assert.include(response.text(), 'pending@example.com')
      assert.notInclude(response.text(), token)
    }

    const signIn = await client
      .post('/api/v1/sessions/sign-in')
      .json({ uid: 'pending@example.com', password: 'password123' })
    signIn.assertStatus(200)
    assert.isFalse(signIn.body().metadata.email_verified)
    assert.notProperty(signIn.body().metadata, 'email_verification_token')
  })

  test('should delete user (soft delete)', async ({ client, assert }) => {
    const userRole = await Role.firstOrCreate(
      { slug: IRole.Slugs.USER },
      {
        name: 'User',
        slug: IRole.Slugs.USER,
        description: 'Regular user role',
      }
    )

    const authUser = await User.create({
      full_name: 'Auth User',
      email: 'auth@example.com',
      username: 'authuser',
      password: 'password123',
    })

    await db.table('user_roles').insert({
      user_id: authUser.id,
      role_id: userRole.id,
    })

    // Assign delete permission to user role
    await assignPermissions(userRole, [IPermission.Actions.DELETE])

    const targetUser = await User.create({
      full_name: 'Delete Me',
      email: 'deleteme@example.com',
      username: 'deleteme',
      password: 'password123',
    })

    const response = await client.delete(`/api/v1/users/${targetUser.id}`).loginAs(authUser)

    response.assertStatus(204)

    // Check if soft deleted
    const deletedUser = await db.from('users').where('id', targetUser.id).first()
    assert.isNotNull(deletedUser)
    assert.isTrue(deletedUser!.is_deleted)

    // Check if not found with normal query due to soft delete scope
    const notFoundUser = await User.find(targetUser.id)
    assert.isNull(notFoundUser)
  })

  test('should require authentication for all operations', async ({ client }) => {
    const responses = await Promise.all([
      client.get('/api/v1/users'),
      client.get('/api/v1/users/1'),
      client.post('/api/v1/users').json({}),
      client.put('/api/v1/users/1').json({}),
      client.delete('/api/v1/users/1'),
    ])

    responses.forEach((response) => {
      response.assertStatus(401)
    })
  })
})
