import { Alert, Button, Container, Group, Loader, Stack } from '@mantine/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { EventForm } from '../components/timeline/EventForm'
import {
	fetchEventForEdit,
	getEventTimelineDestinations,
} from '../lib/timeline/queries'
import { getErrorMessage } from '../lib/utils'
import type { TimelineEvent } from '../types/database'
import type { EventTimelineDestination, TimelinePhotoWithUrl } from '../types/timeline'

type EditableEvent = TimelineEvent & {
  photos: TimelinePhotoWithUrl[]
}

export function EventEditorPage({ mode }: { mode: 'create' | 'edit' }) {
  const { coupleId, eventId } = useParams()
	const destinationRequestRef = useRef(0)
	const [event, setEvent] = useState<EditableEvent | undefined>(undefined)
	const [eventTimelineDestinations, setEventTimelineDestinations] = useState<EventTimelineDestination[]>([])
  const [loadingTimelineDestinations, setLoadingTimelineDestinations] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

	const loadTimelineDestinations = useCallback(async () => {
		const requestId = ++destinationRequestRef.current

		if (!coupleId) {
			setEventTimelineDestinations([])
			return
		}

		setEventTimelineDestinations([])
		setLoadingTimelineDestinations(true)

		try {
			const destinations = await getEventTimelineDestinations(coupleId)

			if (requestId === destinationRequestRef.current) {
				setEventTimelineDestinations(destinations)
			}
		} catch (loadError) {
			if (requestId === destinationRequestRef.current) {
				setError(getErrorMessage(loadError, 'Não foi possível carregar as timelines disponíveis.'))
			}
		} finally {
			if (requestId === destinationRequestRef.current) {
				setLoadingTimelineDestinations(false)
			}
		}
	}, [coupleId])

	const load = useCallback(async () => {
    if (!coupleId) {
      setError('Timeline inválida.')
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
			if (mode === 'create') {
				setEvent(undefined)
				await loadTimelineDestinations()
      } else {
        if (!eventId) {
          throw new Error('Evento inválido.')
        }

        const editableEvent = await fetchEventForEdit(coupleId, eventId)

        setEvent(editableEvent)
			await loadTimelineDestinations()
      }
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Não foi possível carregar o formulário.'))
    } finally {
      setLoading(false)
    }
	}, [coupleId, eventId, loadTimelineDestinations, mode])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)

    return () => window.clearTimeout(timer)
  }, [load])

  if (!coupleId) {
    return null
  }

  return (
    <Container size="md" py={{ base: 'lg', sm: 'xl' }}>
      {loading ? (
        <Group justify="center" py={96}>
          <Loader color="pink" />
        </Group>
      ) : error ? (
        <Stack>
          <Alert color="red" radius={8} title="Erro">
            {error}
          </Alert>
          <Group>
            <Button variant="light" component={Link} to={`/timeline/${coupleId}`}>Voltar à timeline</Button>
            <Button onClick={() => void load()}>Tentar novamente</Button>
          </Group>
        </Stack>
      ) : (
		<EventForm
			coupleId={coupleId}
			event={event}
			timelineDestinations={eventTimelineDestinations}
			loadingTimelineDestinations={loadingTimelineDestinations}
		/>
      )}
    </Container>
  )
}
