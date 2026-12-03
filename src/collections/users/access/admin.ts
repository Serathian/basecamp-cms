import { checkRole } from './checkrole'

const admin = ({ req: { user } }: any) => checkRole(['admin'], user)

export default admin
