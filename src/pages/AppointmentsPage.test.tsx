import { describe, expect, it, vi, beforeEach } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createReview, getSchedule, type ScheduleItemResponse, type ScheduleResponse } from '../api/booking'
import { AppointmentsPage } from './AppointmentsPage'

vi.mock('../api/booking', () => ({
  getSchedule: vi.fn(),
  createReview: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ accessToken: 'token', isAuthenticated: true, user: null }),
}))

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <AppointmentsPage />
    </QueryClientProvider>,
  )
}

const ownerSchedule: ScheduleResponse = {
  view: 'OWNER',
  salons: [
    {
      salonId: 1,
      salonName: 'Studio Glamour',
      cityName: 'София',
      companyName: 'Гламур Груп',
      upcoming: [
        {
          id: 1,
          startsAt: '2026-12-02T07:00:00Z',
          endsAt: '2026-12-02T08:00:00Z',
          status: 'BOOKED',
          priceSnapshot: 55,
          clientNote: null,
          serviceId: 1,
          serviceName: 'Дамско подстригване',
          staffId: 11,
          staffName: 'Мария Петрова',
          clientUserId: 9,
          clientName: 'Иван Иванов',
        },
      ],
      past: [],
    },
    {
      salonId: 2,
      salonName: 'Nails & Beauty',
      cityName: 'София',
      companyName: 'Гламур Груп',
      upcoming: [],
      past: [
        {
          id: 2,
          startsAt: '2026-08-01T07:00:00Z',
          endsAt: '2026-08-01T08:00:00Z',
          status: 'COMPLETED',
          priceSnapshot: 45,
          clientNote: null,
          serviceId: 4,
          serviceName: 'Маникюр с гел лак',
          staffId: 12,
          staffName: 'Ния Иванова',
          clientUserId: 8,
          clientName: 'Петя Петрова',
        },
      ],
    },
  ],
}

describe('AppointmentsPage', () => {
  beforeEach(() => {
    vi.mocked(getSchedule).mockReset()
  })

  it('разделя часовете по обект и показва предстоящи и минали', async () => {
    vi.mocked(getSchedule).mockResolvedValue(ownerSchedule)
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Часове по обекти' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Studio Glamour' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Nails & Beauty' })).toBeInTheDocument()
    expect(screen.getByText('Дамско подстригване')).toBeInTheDocument()
    expect(screen.getByText('Клиент: Иван Иванов · Мария Петрова')).toBeInTheDocument()
    expect(screen.getByText('Маникюр с гел лак')).toBeInTheDocument()
    expect(screen.getAllByText('Предстоящи')).toHaveLength(2)
    expect(screen.getAllByText('Минали')).toHaveLength(2)
    expect(screen.getAllByText('предстоящи плащания')).toHaveLength(2)
    expect(screen.getAllByText('общо дадено')).toHaveLength(2)
    expect(screen.getAllByText('55,00 €').length).toBeGreaterThan(0)
    expect(screen.getAllByText('45,00 €').length).toBeGreaterThan(0)
    expect(screen.getAllByText('0,00 €')).toHaveLength(2)
    expect(screen.getByText('Няма минали часове.')).toBeInTheDocument()
    expect(screen.getByText('Няма предстоящи часове.')).toBeInTheDocument()
    expect(getSchedule).toHaveBeenCalledWith('token')
    expect(screen.queryByRole('button', { name: 'Оцени' })).not.toBeInTheDocument()
  })

  it('показва оценка само за приключен час, който може да се оцени', async () => {
    const user = userEvent.setup()
    vi.mocked(createReview).mockResolvedValue({ id: 1, appointmentId: 7, rating: 5, comment: null })
    vi.mocked(getSchedule).mockResolvedValue({
      view: 'CLIENT',
      salons: [
        {
          salonId: 3,
          salonName: 'Barber Bros',
          cityName: 'София',
          companyName: null,
          upcoming: [],
          past: [
            item(7, 'COMPLETED', true, null),
            item(8, 'COMPLETED', false, 4),
            item(9, 'BOOKED', false, null),
          ],
        },
      ],
    })
    renderPage()

    expect(await screen.findByRole('button', { name: 'Оцени' })).toBeDisabled()
    expect(screen.getByText('Оценка: 4 от 5')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Оцени' })).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: '5 от 5' }))
    await user.click(screen.getByRole('button', { name: 'Оцени' }))
    expect(createReview).toHaveBeenCalledWith('token', 7, { rating: 5, comment: undefined })
  })

  it('показва празно състояние за клиент без часове', async () => {
    vi.mocked(getSchedule).mockResolvedValue({ view: 'CLIENT', salons: [] })
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Моите часове' })).toBeInTheDocument()
    expect(screen.getByText('Все още нямате часове.')).toBeInTheDocument()
  })
})

function item(
  id: number,
  status: string,
  canRate: boolean,
  myRating: number | null,
): ScheduleItemResponse {
  return {
    id,
    startsAt: '2026-08-01T07:00:00Z',
    endsAt: '2026-08-01T08:00:00Z',
    status,
    priceSnapshot: 35,
    clientNote: null,
    serviceId: 7,
    serviceName: `Услуга ${id}`,
    staffId: 11,
    staffName: 'Георги',
    clientUserId: 9,
    clientName: 'Иван',
    canRate,
    myRating,
  }
}
