import { Chip } from '../../components/Chip'
import { stageInfo } from './stages'

/** The stage name beside its color. The name is always written, so color is never the only signal. */
export function StageChip({ stage }: { stage: string }) {
  const info = stageInfo(stage)
  return (
    <Chip dot={info.color} tint={info.tint}>
      {info.name}
    </Chip>
  )
}
