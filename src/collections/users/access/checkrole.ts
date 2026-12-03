import type { User } from '@/payload-types'

export type UserRole = NonNullable<User['roles']>

export const checkRole = (allowedRoles: Array<UserRole>, user?: Partial<User> | null): boolean => {
  if (!user) return false
  return user.roles ? allowedRoles.includes(user.roles) : false
}
