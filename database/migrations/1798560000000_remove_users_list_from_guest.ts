import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * The guest role, inherited by user, used to list every user with their
 * email. Databases created before the default permissions changed still have
 * that grant.
 */
export default class extends BaseSchema {
  async up() {
    this.defer(async (db) => {
      await db
        .from('role_permissions')
        .whereIn('role_id', db.from('roles').select('id').where('slug', 'guest'))
        .whereIn(
          'permission_id',
          db.from('permissions').select('id').where({ resource: 'users', action: 'list' })
        )
        .delete()
    })
  }

  async down() {
    this.defer(async (db) => {
      const role = await db.from('roles').where('slug', 'guest').first()
      const permission = await db
        .from('permissions')
        .where({ resource: 'users', action: 'list' })
        .first()

      if (role && permission) {
        await db
          .table('role_permissions')
          .insert({ role_id: role.id, permission_id: permission.id })
          .onConflict(['role_id', 'permission_id'])
          .ignore()
      }
    })
  }
}
