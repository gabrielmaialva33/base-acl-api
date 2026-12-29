import type LucidRepositoryInterface from '#shared/lucid/lucid_repository_interface'
import type Role from '#modules/role/models/role'

namespace IRole {
  export interface Repository extends LucidRepositoryInterface<typeof Role> {}

  export enum Slugs {
    ROOT = 'root',
    ADMIN = 'admin',
    USER = 'user',
    GUEST = 'guest',
    EDITOR = 'editor',
  }

  /**
   * Roles that only root can grant or remove
   */
  export const PRIVILEGED_SLUGS: Slugs[] = [Slugs.ROOT, Slugs.ADMIN]

  export interface RoleHierarchy {
    [key: string]: string[]
  }

  export const ROLE_HIERARCHY: RoleHierarchy = {
    [Slugs.ROOT]: [Slugs.ADMIN, Slugs.USER, Slugs.GUEST, Slugs.EDITOR],
    [Slugs.ADMIN]: [Slugs.USER, Slugs.GUEST, Slugs.EDITOR],
    [Slugs.EDITOR]: [Slugs.USER],
    [Slugs.USER]: [Slugs.GUEST],
    [Slugs.GUEST]: [],
  }
}

export default IRole
