import { inject } from '@adonisjs/core'
import { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'

import Role from '#modules/role/models/role'
import type User from '#modules/user/models/user'
import IRole from '#modules/role/interfaces/role_interface'
import GetUserService from '#modules/user/services/get-user/get_user_service'
import PermissionCacheService from '#modules/permission/services/cache/permission_cache_service'
import ForbiddenException from '#exceptions/forbidden_exception'

type SyncRolesRequest = {
  actor: User
  userId: number
  roleIds: number[]
}

@inject()
export default class SyncRolesService {
  constructor(private permissionCacheService: PermissionCacheService) {}

  async run({ actor, userId, roleIds }: SyncRolesRequest) {
    const getUserService = await app.container.make(GetUserService)
    const user = await getUserService.run(userId)

    await this.authorize(actor, user, roleIds)

    await user.related('roles').sync(roleIds)
    await this.permissionCacheService.invalidateUserCache(userId)
  }

  /**
   * Only root can grant a privileged role. Syncing replaces the current roles,
   * so only root can change the roles of a user that holds a privileged one.
   */
  private async authorize(actor: User, user: User, roleIds: number[]) {
    if (await this.hasRole(actor, [IRole.Slugs.ROOT])) {
      return
    }

    const privilegedRole = await Role.query()
      .whereIn('id', roleIds)
      .whereIn('slug', IRole.PRIVILEGED_SLUGS)
      .first()

    if (privilegedRole || (await this.hasRole(user, IRole.PRIVILEGED_SLUGS))) {
      const { i18n } = HttpContext.getOrFail()
      throw new ForbiddenException(i18n.t('errors.permission_denied'))
    }
  }

  private async hasRole(user: User, slugs: IRole.Slugs[]): Promise<boolean> {
    const role = await user.related('roles').query().whereIn('slug', slugs).first()
    return role !== null
  }
}
