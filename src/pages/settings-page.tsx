import { ArrowRightIcon, GraduationCapIcon, LockKeyholeIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatMoney, PROMOTION_GOAL } from '@/features/payments/utils/participant-totals'
import { getPageHref } from '@/hooks/use-navigation'
import styles from './settings-page.module.css'

export function SettingsPage() {
  return (
    <section aria-labelledby="titulo-cuota-final" className={styles.page}>
      <div className={styles.surface}>
        <div className={styles.copy}>
          <h1 id="titulo-cuota-final" className="text-lg font-semibold sm:text-2xl">Cuota final de promoción</h1>
          <p className={styles.price}>{formatMoney(PROMOTION_GOAL)}</p>
          <p className="text-sm text-muted-foreground sm:text-base">Por participante · Hasta diciembre</p>
          <Button variant="outline" className="mt-3 w-fit" render={<a href={getPageHref('payments')} />} nativeButton={false}>
            Ver pagos <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </div>
        <div aria-hidden="true" className={styles.illustration}>
          <div className={styles.orbit} />
          <div className={styles.ticket}>
            <GraduationCapIcon />
            <div className={styles.perforation} />
            <span>Precio fijo</span>
          </div>
          <div className={styles.lock}><LockKeyholeIcon /></div>
        </div>
      </div>
    </section>
  )
}
