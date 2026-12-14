import type { Access, PayloadRequest } from 'payload'
import { checkRole } from './checkrole'
import { resolveFieldPassAccess } from '@/lib/fieldPass/session'

export function isStaffUser(req?: PayloadRequest | null): boolean {
  return checkRole(['admin', 'nitf_publisher'], req?.user)
}

export async function hasFieldPassAccess(req?: PayloadRequest | null): Promise<boolean> {
  const resolved = await resolveFieldPassAccess(req)
  return resolved.hasAccess
}

export const fieldPassOrStaff: Access = async ({ req }) => {
  return hasFieldPassAccess(req)
}

export default fieldPassOrStaff
