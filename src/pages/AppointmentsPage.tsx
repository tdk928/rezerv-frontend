import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createReview, getSchedule, type ScheduleItemResponse, type ScheduleView, type SalonScheduleResponse } from '../api/booking'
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

function VisitRating({ item, accessToken }: { item: ScheduleItemResponse; accessToken: string }) {
  const queryClient = useQueryClient()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const mutation = useMutation({
    mutationFn: () => createReview(accessToken, item.id, {
      rating,
      comment: comment.trim() || undefined,
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['schedule'] }),
  })

  if (item.myRating != null) {
    return <p className="mt-2 text-sm font-medium text-ink">Оценка: {item.myRating} от 5</p>
  }
  if (!item.canRate) return null

  return (
    <form
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault()
        mutation.mutate()
      }}
    >
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            aria-label={`${value} от 5`}
            aria-pressed={rating === value}
            onClick={() => setRating(value)}
            className={`h-8 w-8 rounded-full text-sm font-semibold ${rating === value ? 'bg-brand text-white' : 'bg-white/80 text-ink'}`}
          >
            {value}
          </button>
        ))}
      </div>
      <textarea
        value={comment}
        maxLength={2000}
        onChange={(event) => setComment(event.target.value)}
        placeholder="Коментар (по желание)"
        className="mt-2 w-full rounded-xl bg-white/70 px-3 py-2 text-sm text-ink"
      />
      <button
        type="submit"
        disabled={rating < 1 || mutation.isPending}
        className="mt-2 rounded-full bg-brand px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        Оцени
      </button>
      {mutation.error instanceof ApiError && (
        <p className="mt-2 text-sm text-danger">{mutation.error.message}</p>
      )}
    </form>
  )
}

function AppointmentList({
  title,
  sumLabel,
  items,
  view,
  empty,
  accessToken,
}: {
  title: string
  sumLabel: string
  items: ScheduleItemResponse[]
  view: ScheduleView
  empty: string
  accessToken: string | null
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
              {accessToken && <VisitRating item={item} accessToken={accessToken} />}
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
  const visits = query.data?.visits ?? []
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
                    accessToken={accessToken}
                  />
                  <AppointmentList
                    title="Минали"
                    sumLabel="общо дадено"
                    items={salon.past}
                    view={view}
                    empty="Няма минали часове."
                    accessToken={accessToken}
                  />
                </div>
              </section>
            )
          })}
        {view && view !== 'CLIENT' && visits.length > 0 && (
          <VisitsSection visits={visits} accessToken={accessToken} />
        )}
      </div>
    </main>
  )
}

function VisitsSection({
  visits,
  accessToken,
}: {
  visits: SalonScheduleResponse[]
  accessToken: string | null
}) {
  return (
    <div className="mt-2 flex flex-col gap-5">
      <h2 className="text-2xl font-bold text-ink">Посещения като клиент</h2>
      {visits.map((salon) => (
        <section key={`visit-${salon.salonId}`} className="glass rounded-3xl p-5 sm:p-6">
          <header className="mb-5">
            <h3 className="text-xl font-semibold text-ink">{salon.salonName}</h3>
            {salon.cityName && <p className="mt-1 text-sm text-ink-secondary">{salon.cityName}</p>}
          </header>
          <div className="grid gap-6 md:grid-cols-2">
            <AppointmentList
              title="Предстоящи"
              sumLabel="предстоящи плащания"
              items={salon.upcoming}
              view="CLIENT"
              empty="Няма предстоящи часове."
              accessToken={accessToken}
            />
            <AppointmentList
              title="Минали"
              sumLabel="общо дадено"
              items={salon.past}
              view="CLIENT"
              empty="Няма минали часове."
              accessToken={accessToken}
            />
          </div>
        </section>
      ))}
    </div>
  )
}
