import { Chip } from '../../components/Chip'
import { statusInfo } from './status'

export function StatusChip({ status }: { status: string }) {
  const info = statusInfo(status)
  return (
    <Chip dot={info.color} tint={info.tint}>
      {info.name}
    </Chip>
  )
}
