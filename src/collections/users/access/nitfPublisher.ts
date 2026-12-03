import { checkRole } from './checkrole'

const nitfPublisher = ({ req: { user } }: any) =>
  checkRole(['admin', 'nitf_publisher'], user)

export default nitfPublisher
