import { createFileRoute } from '@tanstack/react-router'
import { RolePicker } from '@/features/auth/components/role-picker'

export const Route = createFileRoute('/energia/roles')({
  component: RolePicker,
})
