import { PaymentsMatrix } from '@/features/payments/components/payments-matrix'
import { useNavigation } from '@/hooks/use-navigation'

export function PaymentsPage() {
  const { detailId, navigate } = useNavigation()
  return (
    <div className="min-w-0 flex-1 p-4 sm:p-6">
      <PaymentsMatrix key={detailId} initialParticipantId={detailId} clearInitialParticipant={() => navigate('payments')} />
    </div>
  )
}
