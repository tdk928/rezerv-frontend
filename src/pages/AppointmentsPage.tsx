import { useQuery } from '@tanstack/react-query'
import { getSchedule, type ScheduleItemResponse, type ScheduleView } from '../api/booking'
import { ApiError } from '../api/http'
import { useAuth } from '../auth/AuthContext'
import { formatEuro } from '../lib/formatEuro'

const VIEW_TITLE: Record<ScheduleView, string> = {
  CLIENT: 'Моите часове',
  STAFF: 'Моят график',
  OWNER: 'Часове по обекти',
}

const VIEW_SUBTITLE: Record<ScheduleView, string> = {
  CLIENT: 'Само резервациите, които вие сте направили.',
  STAFF: 'Само часовете, за които имате записани клиенти.',
  OWNER: 'Всички часове във вашите обекти. Всеки обект е отделно.',
}

const STATUS_LABEL: Record<string, string> = {
  BOOKED: 'Запазен',
  COMPLETED: 'Приключен',
  NO_SHOW: 'Неявил се',
  CANCELLED: 'Отказан',
}

function formatWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('bg-BG', {
    timeZone: 'Europe/Sofia',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}

function statusClass(status: string): string {
  if (status === 'COMPLETED') return 'bg-success/15 text-ink'
  if (status === 'CANCELLED' || status === 'NO_SHOW') return 'bg-danger/10 text-danger'
  if (status === 'BOOKED') return 'bg-brand-soft text-brand'
  return 'bg-white/70 text-ink-secondary'
}

function whoLine(view: ScheduleView, item: ScheduleItemResponse): string {
  if (view === 'CLIENT') return `Служител: ${item.staffName}`
  if (view === 'STAFF') return `Клиент: ${item.clientName}`
  return `Клиент: ${item.clientName} · ${item.staffName}`
}

function payableTotal(items: ScheduleItemResponse[]): number {
  return items.reduce((sum, item) => {
    if (item.status === 'CANCELLED') return sum
    return sum + Number(item.priceSnapshot)
  }, 0)
}

function AppointmentList({
  title,
  sumLabel,
  items,
  view,
  empty,
}: {
  title: string
  sumLabel: string
  items: ScheduleItemResponse[]
  view: ScheduleView
  empty: string
}) {
  return (
    <section>
      <div className="mb-3 flex items-end justify-between gap-3 border-b border-black/10 pb-2">
        <h3 className="text-lg font-bold text-ink">{title}</h3>
        <p className="text-right">
          <span className="block text-lg font-bold text-ink">{formatEuro(payableTotal(items))} €</span>
          <span className="text-xs font-medium text-ink-secondary">{sumLabel}</span>
        </p>
      </div>
      {items.length === 0 ? (
        <p className="rounded-2xl bg-white/40 px-4 py-3 text-sm text-ink-secondary">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={item.id} className="rounded-2xl bg-white/55 px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-ink">{item.serviceName}</p>
                  <p className="mt-0.5 text-sm text-ink-secondary">{formatWhen(item.startsAt)}</p>
                  <p className="mt-1 text-sm text-ink-secondary">{whoLine(view, item)}</p>
                  {item.clientNote && (
                    <p className="mt-1 text-sm text-ink-muted">{item.clientNote}</p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(item.status)}`}>
                    {STATUS_LABEL[item.status] ?? item.status}
                  </span>
                  <p className="mt-2 text-sm font-medium text-ink">{formatEuro(item.priceSnapshot)} €</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function AppointmentsPage() {
  const { accessToken } = useAuth()
  const query = useQuery({
    queryKey: ['schedule'],
    queryFn: () => getSchedule(accessToken!),
    enabled: accessToken !== null,
  })

  const view = query.data?.view
  const salons = query.data?.salons ?? []
  const errorMessage =
    query.error instanceof ApiError ? query.error.message : query.isError ? 'Неуспешно зареждане на часовете.' : null

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-ink">
          {view ? VIEW_TITLE[view] : 'Часове'}
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          {view ? VIEW_SUBTITLE[view] : 'Предстоящи и минали часове.'}
        </p>
      </div>

      {query.isLoading && <p className="text-sm text-ink-muted">Зареждане…</p>}
      {errorMessage && (
        <p className="glass-tint rounded-2xl px-4 py-3 text-sm text-danger">{errorMessage}</p>
      )}

      {query.data && salons.length === 0 && (
        <div className="glass rounded-3xl p-8 text-center">
          <p className="text-ink-secondary">Все още нямате часове.</p>
        </div>
      )}

      <div className="flex flex-col gap-5">
        {view &&
          salons.map((salon) => {
            const place = [salon.companyName, salon.cityName].filter(Boolean).join(' · ')
            return (
              <section key={salon.salonId} className="glass rounded-3xl p-5 sm:p-6">
                <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold text-ink">{salon.salonName}</h2>
                    {place && <p className="mt-1 text-sm text-ink-secondary">{place}</p>}
                  </div>
                  <p className="text-sm text-ink-muted">
                    {salon.upcoming.length} предстоящи · {salon.past.length} минали
                  </p>
                </header>
                <div className="grid gap-6 md:grid-cols-2">
                  <AppointmentList
                    title="Предстоящи"
                    sumLabel="предстоящи плащания"
                    items={salon.upcoming}
                    view={view}
                    empty="Няма предстоящи часове."
                  />
                  <AppointmentList
                    title="Минали"
                    sumLabel="общо дадено"
                    items={salon.past}
                    view={view}
                    empty="Няма минали часове."
                  />
                </div>
              </section>
            )
          })}
      </div>
    </main>
  )
}
