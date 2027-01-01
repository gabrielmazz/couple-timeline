import { PageHero, PageState, PageError } from '../components/planning/PlanningUI'
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Container,
  Divider,
  Group,
  Image,
  Loader,
  Modal,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Tabs,
  Text,
  Textarea,
  TextInput,
  ThemeIcon,
  Title,
} from '@mantine/core'
import { DateInput } from '@mantine/dates'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import {
  CalendarDays,
  ExternalLink,
  Gift,
  Heart,
  Pencil,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useForm } from '@mantine/form'
import { Link } from 'react-router-dom'
import {
  createGift,
  deleteGift,
  giftCategories,
  updateGift,
  updateGiftStatus,
  type GiftInput,
} from '../lib/gifts/actions'
import { getGiftPageData, watchGifts, type GiftPageData, type GiftPageItem } from '../lib/gifts/queries'
import { useAuth } from '../components/auth/auth-context'
import { formatDate, getErrorMessage } from '../lib/utils'
import type { CoupleGift, GiftPriority, GiftStatus } from '../types/database'

type GiftFormValues = {
  title: string
  description: string
  imageUrl: string
  linkUrl: string
  priceMin: number | ''
  priceMax: number | ''
  category: CoupleGift['category']
  priority: GiftPriority
  status: GiftStatus
  isSurprise: boolean
  relatedDate: string
}

const emptyFormValues: GiftFormValues = {
  title: '',
  description: '',
  imageUrl: '',
  linkUrl: '',
  priceMin: '',
  priceMax: '',
  category: 'Outro',
  priority: 'medium',
  status: 'wanted',
  isSurprise: false,
  relatedDate: '',
}

const priorityLabels: Record<GiftPriority, string> = {
  low: 'Se eu ganhar, fico feliz',
  medium: 'Seria muito bom',
  high: 'Quero muito',
}

const statusLabels: Record<GiftStatus, string> = {
  wanted: 'Na lista',
  purchased: 'Comprado',
  received: 'Recebido',
}

const statusColors: Record<GiftStatus, string> = {
  wanted: 'pink',
  purchased: 'grape',
  received: 'green',
}

function formatPriceRange(gift: CoupleGift) {
  const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

  if (gift.price_min !== null && gift.price_max !== null) {
    return `${formatter.format(gift.price_min)} – ${formatter.format(gift.price_max)}`
  }

  if (gift.price_min !== null) {
    return `A partir de ${formatter.format(gift.price_min)}`
  }

  if (gift.price_max !== null) {
    return `Até ${formatter.format(gift.price_max)}`
  }

  return null
}

function toGiftInput(values: GiftFormValues, coupleId: string, recipientId: string): GiftInput {
  return {
    coupleId,
    recipientId,
    title: values.title,
    description: values.description.trim() || null,
    imageUrl: values.imageUrl.trim() || null,
    linkUrl: values.linkUrl.trim() || null,
    priceMin: values.priceMin === '' ? null : values.priceMin,
    priceMax: values.priceMax === '' ? null : values.priceMax,
    category: values.category,
    priority: values.priority,
    status: values.status,
    isSurprise: values.isSurprise,
    relatedDate: values.relatedDate || null,
  }
}

function GiftCard({
  gift,
  canEdit,
  canMarkStatus,
  isUpdating,
  onEdit,
  onDelete,
  onStatusChange,
}: {
  gift: GiftPageItem
  canEdit: boolean
  canMarkStatus: boolean
  isUpdating: boolean
  onEdit: (gift: GiftPageItem) => void
  onDelete: (gift: GiftPageItem) => void
  onStatusChange: (gift: GiftPageItem, status: GiftStatus) => void
}) {
  const priceRange = formatPriceRange(gift)

  return (
    <Card className="gift-card glass-panel" radius={8} withBorder padding={0}>
      {gift.image_url ? (
        <Image
          src={gift.image_url}
          alt={`Imagem de ${gift.title}`}
          className="gift-card-image"
          width={640}
          height={360}
          fit="cover"
          loading="lazy"
        />
      ) : (
        <div className="gift-card-image gift-card-image-placeholder" aria-hidden="true">
          <Gift size={34} />
        </div>
      )}

      <Stack gap="sm" p="md">
        <Group justify="space-between" align="flex-start" gap="xs" wrap="nowrap">
          <Stack gap={4} className="gift-card-content">
            <Text fw={800} size="lg" className="gift-card-title">
              {gift.title}
            </Text>
            <Group gap={6} wrap="wrap">
              <Badge color={statusColors[gift.status]} variant="light">
                {statusLabels[gift.status]}
              </Badge>
              <Badge color="grape" variant="outline">
                {gift.category}
              </Badge>
              {gift.is_surprise ? (
                <Badge color="orange" variant="light" leftSection={<Sparkles size={12} />}>
                  {gift.privateSurprise ? 'Surpresa privada' : 'Surpresa compartilhada'}
                </Badge>
              ) : null}
            </Group>
          </Stack>

          {canEdit ? (
            <Group gap={2} wrap="nowrap">
              <ActionIcon variant="subtle" color="pink" aria-label={`Editar ${gift.title}`} onClick={() => onEdit(gift)}>
                <Pencil size={16} />
              </ActionIcon>
              <ActionIcon variant="subtle" color="red" aria-label={`Excluir ${gift.title}`} onClick={() => onDelete(gift)}>
                <Trash2 size={16} />
              </ActionIcon>
            </Group>
          ) : null}
        </Group>

        {gift.description ? (
          <Text size="sm" c="dimmed" className="gift-card-description">
            {gift.description}
          </Text>
        ) : null}

        <Group gap="md" className="gift-card-meta">
          {priceRange ? <Text size="sm" fw={700}>{priceRange}</Text> : null}
          <Text size="xs" c="dimmed">{priorityLabels[gift.priority]}</Text>
        </Group>

        {gift.related_date ? (
          <Group gap={6} c="dimmed">
            <CalendarDays size={15} aria-hidden="true" />
            <Text size="xs">Para {formatDate(gift.related_date)}</Text>
          </Group>
        ) : null}

        <Group gap="xs" mt={4}>
          {gift.link_url ? (
            <Button
              component="a"
              href={gift.link_url}
              target="_blank"
              rel="noreferrer"
              variant="light"
              color="pink"
              size="xs"
              leftSection={<ExternalLink size={14} />}
            >
              Ver produto
            </Button>
          ) : null}
          {canMarkStatus && gift.status === 'wanted' ? (
            <Button
              variant="subtle"
              color="grape"
              size="xs"
              leftSection={<ShoppingBag size={14} />}
              onClick={() => onStatusChange(gift, 'purchased')}
              loading={isUpdating}
            >
              Marcar como comprado
            </Button>
          ) : null}
          {canMarkStatus && gift.status === 'purchased' ? (
            <Button
              variant="subtle"
              color="green"
              size="xs"
              leftSection={<Heart size={14} />}
              onClick={() => onStatusChange(gift, 'received')}
              loading={isUpdating}
            >
              {gift.privateSurprise ? 'Revelar após entregar' : 'Marcar como recebido'}
            </Button>
          ) : null}
        </Group>
      </Stack>
    </Card>
  )
}

export function GiftsPage() {
  const { user } = useAuth()
  return user ? <GiftsContent key={user.id} /> : null
}

function GiftsContent() {
  const [data, setData] = useState<GiftPageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [watchVersion, setWatchVersion] = useState(0)
  const [activeTab, setActiveTab] = useState('mine')
  const [modalOpened, setModalOpened] = useState(false)
  const [editingGift, setEditingGift] = useState<GiftPageItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null)
  const form = useForm<GiftFormValues>({
    mode: 'controlled',
    initialValues: emptyFormValues,
    validate: {
      title: (value) => (value.trim().length >= 2 ? null : 'Informe o nome do presente.'),
      priceMax: (value, values) =>
        value !== '' && values.priceMin !== '' && value < values.priceMin
          ? 'O valor máximo deve ser maior ou igual ao mínimo.'
          : null,
    },
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const result = await getGiftPageData()
      setData(result)
      setWatchVersion(value => value + 1)
      if (!result.tree) setLoading(false)
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Não foi possível carregar a lista de presentes.'))
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const currentUserId = data?.profile.id ?? null
  const coupleId = data?.tree?.root.id ?? null
  useEffect(() => {
    if (!coupleId || !currentUserId) return
    return watchGifts(coupleId, currentUserId, gifts => {
      setData(previous => previous && previous.profile.id === currentUserId && previous.tree?.root.id === coupleId ? { ...previous, gifts } : previous)
      setLoading(false)
      setError(null)
    }, watchError => {
      setError(getErrorMessage(watchError, 'Não foi possível sincronizar presentes.'))
      setLoading(false)
    })
  }, [coupleId, currentUserId, watchVersion])
  const partnerId = data?.partner?.id ?? null
  const partnerName = data?.partner?.name || 'seu parceiro'
  const ownGifts = useMemo(
    () => data?.gifts.filter((gift) => gift.recipient_id === currentUserId) ?? [],
    [currentUserId, data?.gifts],
  )
  const partnerGifts = useMemo(
    () => data?.gifts.filter((gift) => gift.recipient_id === partnerId) ?? [],
    [data?.gifts, partnerId],
  )
  const visibleGifts = activeTab === 'mine' ? ownGifts : partnerGifts
  const activeListIsMine = activeTab === 'mine'
  const activeRecipientId = activeListIsMine ? currentUserId : partnerId

  function openCreate() {
    setEditingGift(null)
    form.setValues(emptyFormValues)
    form.resetDirty()
    setModalOpened(true)
  }

  function openEdit(gift: GiftPageItem) {
    setEditingGift(gift)
    form.setValues({
      title: gift.title,
      description: gift.description ?? '',
      imageUrl: gift.image_url ?? '',
      linkUrl: gift.link_url ?? '',
      priceMin: gift.price_min ?? '',
      priceMax: gift.price_max ?? '',
      category: gift.category,
      priority: gift.priority,
      status: gift.status,
      isSurprise: gift.is_surprise,
      relatedDate: gift.related_date ?? '',
    })
    form.resetDirty()
    setModalOpened(true)
  }

  function confirmDelete(gift: GiftPageItem) {
    modals.openConfirmModal({
      title: 'Excluir presente',
      centered: true,
      children: <Text size="sm">Esta ação remove “{gift.title}” da lista.</Text>,
      labels: { confirm: 'Excluir', cancel: 'Cancelar' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await deleteGift(gift.id, gift.privateSurprise)
          notifications.show({ color: 'green', title: 'Presente excluído', message: 'A lista foi atualizada.' })
        } catch (deleteError) {
          notifications.show({ color: 'red', title: 'Erro ao excluir', message: getErrorMessage(deleteError) })
        }
      },
    })
  }

  async function handleSubmit(values: GiftFormValues) {
    if (!coupleId) {
      return
    }

    setSaving(true)

    try {
      if (!activeRecipientId) {
        throw new Error('Vincule a outra pessoa antes de adicionar presentes para ela.')
      }

      const input = toGiftInput(values, coupleId, editingGift?.recipient_id ?? activeRecipientId)
      if (editingGift) {
        await updateGift({ ...input, giftId: editingGift.id, privateSurprise: editingGift.privateSurprise })
      } else {
        await createGift(input)
      }
      notifications.show({
        color: 'green',
        title: editingGift ? 'Presente atualizado' : 'Presente adicionado',
        message: 'A lista do casal foi atualizada.',
      })
      setModalOpened(false)
    } catch (saveError) {
      notifications.show({ color: 'red', title: 'Não foi possível salvar', message: getErrorMessage(saveError) })
    } finally {
      setSaving(false)
    }
  }

  function requestStatusChange(gift: GiftPageItem, status: GiftStatus) {
    if (gift.privateSurprise && status === 'received') {
      modals.openConfirmModal({
        title: 'Revelar presente?',
        centered: true,
        children: <Text size="sm">O presente será marcado como recebido e aparecerá na lista compartilhada. Confirme apenas se a entrega já aconteceu.</Text>,
        labels: { confirm: 'Entreguei, revelar', cancel: 'Cancelar' },
        confirmProps: { color: 'pink' },
        onConfirm: () => { void handleStatusChange(gift, status) },
      })
    } else void handleStatusChange(gift, status)
  }

  async function handleStatusChange(gift: GiftPageItem, status: GiftStatus) {
    setUpdatingStatus(gift.id)

    try {
      await updateGiftStatus({ giftId: gift.id, status, privateSurprise: gift.privateSurprise })
      notifications.show({ color: 'green', title: 'Status atualizado', message: 'A lista foi atualizada.' })
    } catch (statusError) {
      notifications.show({ color: 'red', title: 'Não foi possível atualizar', message: getErrorMessage(statusError) })
    } finally {
      setUpdatingStatus(null)
    }
  }

  if (loading) {
    return (
      <Container size="lg">
        <Group justify="center" py={96}>
          <Loader color="pink" />
        </Group>
      </Container>
    )
  }

  if (error) {
    return (
      <Container size="lg" py="xl">
        <PageError title="Erro ao carregar presentes" message={error} retry={() => void load()} />
      </Container>
    )
  }

  if (!data?.tree || !coupleId) {
    return (
      <Container size="md" py={{ base: 'lg', sm: 'xl' }}>
        <PageState icon={<Gift size={24} />} title="Crie a timeline do casal primeiro" message="As listas de presentes ficam vinculadas à timeline principal do relacionamento." action={<Button component={Link} to="/dashboard" color="pink" size="sm">Ir para o dashboard</Button>} />
      </Container>
    )
  }

  const listLabel = activeListIsMine ? 'Sua lista' : `Lista de ${partnerName}`

  return (
    <Container className="gifts-page" size="lg" py={{ base: 'lg', sm: 'xl' }}>
      <Stack gap="xl">
        <PageHero eyebrow="Pequenos desejos" title="Lista de presentes" description="Guardem ideias para surpreender um ao outro nas próximas datas especiais." actions={activeRecipientId ? <Button color="pink" leftSection={<Plus size={17} />} onClick={openCreate}>{activeListIsMine ? 'Adicionar para mim' : `Adicionar para ${partnerName}`}</Button> : undefined} />

        <Card className="glass-panel gifts-intro-card" radius={8} withBorder p={{ base: 'md', sm: 'lg' }}>
          <Group align="flex-start" gap="md" wrap="nowrap">
            <ThemeIcon color="pink" variant="light" size="lg" radius="xl">
              <Gift size={20} />
            </ThemeIcon>
            <Stack gap={3}>
              <Text fw={700}>As duas pessoas podem contribuir</Text>
              <Text size="sm" c="dimmed">
                {data.partner
                  ? 'Adicione desejos para você ou planeje uma surpresa para seu par. Novas surpresas privadas permanecem visíveis apenas para quem as criou até a entrega.'
                  : 'Vincule a outra pessoa no seu perfil para compartilhar as duas listas.'}
              </Text>
            </Stack>
          </Group>
        </Card>

        <Tabs value={activeTab} onChange={(value) => setActiveTab(value ?? 'mine')} keepMounted={false} variant="outline">
          <Tabs.List>
            <Tabs.Tab value="mine" leftSection={<Heart size={15} />}>
              Minha lista ({ownGifts.length})
            </Tabs.Tab>
            <Tabs.Tab value="partner" leftSection={<Gift size={15} />}>
              {data.partner ? `Para ${partnerName}` : 'Para meu parceiro'} ({partnerGifts.length})
            </Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value={activeTab} pt="xl">
            <Stack gap="md">
              <Group justify="space-between" align="flex-end">
                <Stack gap={2}>
                  <Title order={2} size="h3">{listLabel}</Title>
                  <Text size="sm" c="dimmed">
                    {activeListIsMine ? 'Itens que você gostaria de receber.' : 'Ideias para presentear seu parceiro.'}
                  </Text>
                </Stack>
                <Text size="sm" c="dimmed">{visibleGifts.length} {visibleGifts.length === 1 ? 'item' : 'itens'}</Text>
              </Group>

              {visibleGifts.length > 0 ? (
                <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="lg">
                  {visibleGifts.map((gift) => (
                    <GiftCard
                      key={gift.id}
                      gift={gift}
                      canEdit={gift.created_by === currentUserId}
                      canMarkStatus={gift.recipient_id !== currentUserId}
                      isUpdating={updatingStatus === gift.id}
                      onEdit={openEdit}
                      onDelete={confirmDelete}
                      onStatusChange={requestStatusChange}
                    />
                  ))}
                </SimpleGrid>
              ) : (
                <PageState icon={<Gift size={28} />} title={activeListIsMine ? 'Sua lista está esperando ideias' : 'Ainda não há presentes aqui'}
                  message={activeListIsMine ? 'Salve links, experiências e pequenas vontades para facilitar as próximas surpresas.' : data.partner ? `Ainda não há ideias de presentes para ${partnerName}.` : 'Quando a outra pessoa estiver vinculada, os presentes dela aparecerão aqui.'}
                  action={activeRecipientId ? <Button color="pink" leftSection={<Plus size={16} />} onClick={openCreate}>{activeListIsMine ? 'Adicionar primeiro presente' : `Adicionar presente para ${partnerName}`}</Button> : undefined} />
              )}
            </Stack>
          </Tabs.Panel>
        </Tabs>
      </Stack>

      <Modal
        opened={modalOpened}
        onClose={() => setModalOpened(false)}
        title={editingGift ? 'Editar presente' : 'Adicionar presente'}
        centered
        size="lg"
      >
        <form onSubmit={form.onSubmit(handleSubmit)}>
          <Stack gap="md">
            <TextInput
              label="Nome do presente"
              placeholder="Ex.: fone sem fio…"
              required
              maxLength={120}
              autoComplete="off"
              {...form.getInputProps('title')}
            />
            <Textarea
              label="Descrição"
              placeholder="Cor, tamanho, modelo ou qualquer detalhe importante…"
              maxLength={1000}
              autosize
              minRows={3}
              {...form.getInputProps('description')}
            />
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label="URL da foto"
                placeholder="https://…"
                type="url"
                autoComplete="off"
                {...form.getInputProps('imageUrl')}
              />
              <TextInput
                label="Link do produto"
                placeholder="https://…"
                type="url"
                autoComplete="url"
                {...form.getInputProps('linkUrl')}
              />
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <NumberInput
                label="Preço mínimo"
                placeholder="R$ 0,00"
                min={0}
                decimalScale={2}
                fixedDecimalScale={false}
                prefix="R$ "
                value={form.values.priceMin}
                onChange={(value) => form.setFieldValue('priceMin', value === '' ? '' : Number(value))}
                error={form.errors.priceMin}
              />
              <NumberInput
                label="Preço máximo"
                placeholder="R$ 0,00"
                min={0}
                decimalScale={2}
                fixedDecimalScale={false}
                prefix="R$ "
                value={form.values.priceMax}
                onChange={(value) => form.setFieldValue('priceMax', value === '' ? '' : Number(value))}
                error={form.errors.priceMax}
              />
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <Select
                label="Categoria"
                data={giftCategories.map((category) => ({ value: category, label: category }))}
                {...form.getInputProps('category')}
              />
              <Select
                label="Prioridade"
                data={Object.entries(priorityLabels).map(([value, label]) => ({ value, label }))}
                {...form.getInputProps('priority')}
              />
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <Select
                label="Status"
                data={Object.entries(statusLabels).filter(([value]) => !(editingGift?.privateSurprise || (!editingGift && form.values.isSurprise)) || value !== 'received').map(([value, label]) => ({ value, label }))}
                {...form.getInputProps('status')}
              />
              <DateInput
                label="Data especial"
                placeholder="Selecione uma data…"
                valueFormat="DD/MM/YYYY"
                locale="pt-br"
                clearable
                value={form.values.relatedDate || null}
                onChange={(value) => form.setFieldValue('relatedDate', value ?? '')}
              />
            </SimpleGrid>
            <Switch
              label="Surpresa privada"
              description={editingGift ? (editingGift.privateSurprise ? 'Só você vê este presente. Use Revelar após entregar para compartilhá-lo.' : 'Os presentes compartilhados existentes continuam compartilhados.') : activeListIsMine ? 'Disponível apenas para presentes destinados ao seu par.' : 'Seu par não terá acesso enquanto você não confirmar a entrega.'}
              disabled={Boolean(editingGift) || activeListIsMine}
              checked={Boolean(editingGift?.privateSurprise || (!editingGift && !activeListIsMine && form.values.isSurprise))}
              onChange={(event) => {
                const checked = event.currentTarget.checked
                form.setFieldValue('isSurprise', checked)
                if (checked && form.values.status === 'received') form.setFieldValue('status', 'wanted')
              }}
            />
            <Divider />
            <Group justify="flex-end">
              <Button variant="subtle" color="gray" onClick={() => setModalOpened(false)}>
                Cancelar
              </Button>
              <Button type="submit" color="pink" loading={saving}>
                {editingGift ? 'Salvar alterações' : 'Adicionar à lista'}
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Container>
  )
}
