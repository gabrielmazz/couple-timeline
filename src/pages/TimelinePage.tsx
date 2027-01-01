import { Alert, Button, Card, Container, Group, Loader, SimpleGrid, Stack, Text } from '@mantine/core'
import { RefreshCcw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../components/auth/auth-context'
import { TimelineView } from '../components/timeline/TimelineView'
import Counter from '../components/ui/Counter'
import { fetchTimeline, fetchTimelineEventPhotos, watchTimelineWindow } from '../lib/timeline/queries'
import { getErrorMessage, getRelationshipDays } from '../lib/utils'
import type { TimelineCursor, TimelineFilters, TimelinePage as TimelinePageData } from '../types/timeline'

function getInitialFilters(): TimelineFilters {
	const now = new Date()

	return {
		year: now.getFullYear(),
		month: now.getMonth() + 1,
		sortOrder: 'asc',
	}
}

type TimelineLoadRequest = {
	silent?: boolean
	visibleCount?: number
	append?: boolean
	cursor?: TimelineCursor | null
	filters: TimelineFilters
}

export function TimelinePage() {
	const { coupleId } = useParams()
	const { user, loading } = useAuth()
	if (loading) return <Group justify="center" py={96}><Loader color="pink" /></Group>
	return <TimelinePageContent key={`${user?.id ?? 'anonymous'}:${coupleId}`} coupleId={coupleId} />
}

function TimelinePageContent({ coupleId }: { coupleId: string | undefined }) {
	const [payload, setPayload] = useState<TimelinePageData | null>(null)
	const [filters, setFilters] = useState<TimelineFilters>(getInitialFilters)
	const [loading, setLoading] = useState(true)
	const [loadingMore, setLoadingMore] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [loadMoreError, setLoadMoreError] = useState<string | null>(null)
	const requestIdRef = useRef(0)
	const payloadRef = useRef<TimelinePageData | null>(null)
	const pendingRef = useRef(false)
	const appliedFiltersRef = useRef<TimelineFilters | null>(null)

	const loadTimeline = useCallback(async ({ filters: nextFilters, cursor = null, append = false, silent = false, visibleCount = 12 }: TimelineLoadRequest) => {
		if (!coupleId) {
			setError('Timeline inválida.')
			setLoading(false)
			return
		}

		const requestId = requestIdRef.current + 1
		pendingRef.current = true
		requestIdRef.current = requestId

		if (append) {
			setLoadingMore(true)
			setLoadMoreError(null)
		} else if (!silent) {
			setLoading(true)
		}

		if (!silent) setError(null)

		try {
			const firstPage = await fetchTimeline(coupleId, { filters: nextFilters, cursor, knownYears: append ? payloadRef.current?.years : undefined })
			let page = firstPage
			// On realtime invalidation, keep the number of loaded rows instead
			// of jumping the user's scroll position back to its initial page.
			while (silent && page.events.length < visibleCount && page.nextCursor) {
				if (requestId !== requestIdRef.current) return
				const nextPage = await fetchTimeline(coupleId, { filters: nextFilters, cursor: page.nextCursor, knownYears: firstPage.years, pageSize: Math.min(48, visibleCount - page.events.length) })
				page = { ...firstPage, events: [...page.events, ...nextPage.events], nextCursor: nextPage.nextCursor }
			}

			if (requestId !== requestIdRef.current) {
				return
			}

			appliedFiltersRef.current = nextFilters
			setFilters(nextFilters)
			const previousPayload = payloadRef.current
			const nextPayload = append && previousPayload
					? {
						...page,
						events: [...new Map([...previousPayload.events, ...page.events].map(event => [event.id, event])).values()],
						years: previousPayload.years,
						currentMonthEventCount: previousPayload.currentMonthEventCount,
					}
					: page
			payloadRef.current = nextPayload
			setPayload(nextPayload)
		} catch (loadError) {
			if (requestId !== requestIdRef.current) {
				return
			}

			if (append) {
				setLoadMoreError(getErrorMessage(loadError, 'Não foi possível carregar mais momentos.'))
			} else if (!silent) {
				payloadRef.current = null
				setPayload(null)
				setError(getErrorMessage(loadError, 'Não foi possível carregar a timeline.'))
			}
		} finally {
			if (requestId === requestIdRef.current) {
				pendingRef.current = false
				setLoading(false)
				setLoadingMore(false)
			}
		}
	}, [coupleId])

	useEffect(() => {
		const timer = window.setTimeout(() => {
			void loadTimeline({ filters: getInitialFilters() })
		}, 0)

		return () => { window.clearTimeout(timer); requestIdRef.current += 1; pendingRef.current = false }
	}, [loadTimeline])

	const watchedCount = Math.max(payload?.events.length ?? 0, 12)
	const yearsKey = JSON.stringify(payload?.years ?? [])
	const hasPayload = Boolean(payload)
	useEffect(() => {
		if (!coupleId || !hasPayload) return
		let active = true
		let queued: ReturnType<typeof window.setTimeout> | undefined
		const compareWindow = (next: { events: Array<{id: string; updated_at: string}>; hasMore: boolean; includesChildren: boolean }) => {
			window.clearTimeout(queued)
			if (!active || appliedFiltersRef.current !== filters) return
			if (pendingRef.current) {
				queued = window.setTimeout(() => compareWindow(next), 150)
				return
			}
			const current = payloadRef.current
			if (!current || current.events.length > watchedCount) return
			const sameRows = current.events.length === next.events.length && current.events.every((row, index) =>
				row.id === next.events[index]?.id && row.updated_at === next.events[index]?.updated_at)
			if (!sameRows || Boolean(current.nextCursor) !== next.hasMore || current.includesChildren !== next.includesChildren) {
				void loadTimeline({ filters, silent: true, visibleCount: watchedCount })
			}
		}
		const stop = watchTimelineWindow(coupleId, filters, JSON.parse(yearsKey) as number[], watchedCount, compareWindow,
			error => console.warn('Falha na sincronização da timeline:', getErrorMessage(error)))
		return () => { active = false; stop(); window.clearTimeout(queued) }
	}, [coupleId, filters, hasPayload, watchedCount, yearsKey, loadTimeline])


	const relationshipDays = payload?.couple.relationship_started_at
		? getRelationshipDays(payload.couple.relationship_started_at)
		: null


	return (
		<Container size="lg">
			{loading && !payload ? (
				<Group justify="center" py={96}>
					<Loader color="pink" />
				</Group>
			) : error ? (
				<Stack py="xl">
					<Alert color="red" radius={8} title="Erro ao carregar timeline">
						{error}
					</Alert>
					<Group>
						<Button component={Link} to="/dashboard" variant="light" color="pink">
							Dashboard
						</Button>
						<Button
							color="pink"
							leftSection={<RefreshCcw size={16} />}
							onClick={() => void loadTimeline({ filters })}
						>
							Tentar novamente
						</Button>
					</Group>
				</Stack>
			) : payload ? (
				<>
					<TimelineView
						couple={payload.couple}
						events={payload.events}
						years={payload.years}
						isMember={payload.isMember}
						canEdit={payload.canEdit}
						includesChildren={payload.includesChildren}
						filters={filters}
						isLoading={loading}
						isLoadingMore={loadingMore}
						loadMoreError={loadMoreError}
						hasMore={Boolean(payload.nextCursor)}
						onFiltersChange={(nextFilters) => void loadTimeline({ filters: nextFilters })}
						onLoadMore={() =>
							payload.nextCursor
								? void loadTimeline({ filters, cursor: payload.nextCursor, append: true })
								: undefined
						}
						onSelectEvent={fetchTimelineEventPhotos}
						onDeleted={() => void loadTimeline({ filters })}
					/>

					{relationshipDays !== null ? (
						<Stack gap="lg" pb="xl">
							<Card className="timeline-card timeline-stats-card glass-panel" radius={8} p="xl" withBorder>
								<SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xl">
									<Stack align="center" gap={6}>
										<Text c="dimmed" fw={700} tt="uppercase" size="xs">
											Nossa história já dura
										</Text>
										<div aria-label={`${relationshipDays} ${relationshipDays === 1 ? 'dia' : 'dias'} de relacionamento`}>
											<Counter
												value={relationshipDays}
												fontSize={64}
												gap={2}
												horizontalPadding={4}
												fontWeight={800}
												textColor="var(--palette-blush)"
											/>
										</div>
										<Text c="dimmed" size="sm">
											{relationshipDays === 1 ? 'dia juntos' : 'dias juntos'}
										</Text>
									</Stack>
									<Stack align="center" gap={6}>
										<Text c="dimmed" fw={700} tt="uppercase" size="xs">
											Registros deste mês
										</Text>
										<div
											aria-label={`${payload.currentMonthEventCount} ${
												payload.currentMonthEventCount === 1 ? 'evento registrado' : 'eventos registrados'
											} no mês atual`}
										>
											<Counter
												value={payload.currentMonthEventCount}
												fontSize={64}
												gap={2}
												horizontalPadding={4}
												fontWeight={800}
												textColor="var(--palette-blush)"
											/>
										</div>
										<Text c="dimmed" size="sm">
											{payload.currentMonthEventCount === 1 ? 'evento neste mês' : 'eventos neste mês'}
										</Text>
									</Stack>
								</SimpleGrid>
							</Card>
						</Stack>
					) : null}
				</>
			) : null}
		</Container>
	)
}
