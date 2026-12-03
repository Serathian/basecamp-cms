import { checkRole } from './checkrole'

const published = ({ req: { user } }: any) => {
  // Admins see everything (drafts + published)
  if (checkRole(['admin'], user)) return true

  // Unauthenticated and non-admin callers see only published
  return { status: { equals: 'published' } }
}

export default published
