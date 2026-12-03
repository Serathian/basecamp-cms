import { checkRole } from './checkrole'

const nitfPublished = ({ req: { user } }: any) => {
  // Admins and NITF publishers see everything (drafts + published)
  if (checkRole(['admin', 'nitf_publisher'], user)) return true

  // Unauthenticated callers see only published
  return { status: { equals: 'published' } }
}

export default nitfPublished
