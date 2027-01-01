import { Alert, Button, Group, Modal, Paper, SegmentedControl, SimpleGrid, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import type { ReactNode } from 'react'
import './planning-ui.css'

export function PageHero({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description?: string; actions?: ReactNode }) {
  return <Paper radius={8} p={{ base: 'lg', sm: 'xl' }} withBorder className="couple-page-hero">
    <Group justify="space-between" align="flex-end" gap="md">
      <Stack gap={5} maw={640}>
        <Text c="var(--palette-blush)" fw={800} tt="uppercase" size="xs">{eyebrow}</Text>
        <Title order={1}>{title}</Title>
        {description && <Text c="dimmed">{description}</Text>}
      </Stack>
      {actions && <Group gap="xs" className="couple-actions">{actions}</Group>}
    </Group>
  </Paper>
}

export function SummaryCard({ label, value, icon, detail }: { label: string; value: ReactNode; icon?: ReactNode; detail?: ReactNode }) {
  return <Paper radius={8} p="md" withBorder className="couple-summary-card">
    <Stack gap={6}>
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <Text fw={700} c="dimmed" size="sm">{label}</Text>
        {icon && <ThemeIcon variant="light" color="pink" size={34}>{icon}</ThemeIcon>}
      </Group>
      <Text size="xl" fw={800} component="div">{value}</Text>
      {detail && <Text size="xs" c="dimmed" component="div">{detail}</Text>}
    </Stack>
  </Paper>
}

export function SummaryGrid({ children }: { children: ReactNode }) {
  return <SimpleGrid cols={{ base: 1, xs: 2, md: 3 }} spacing="sm">{children}</SimpleGrid>
}

export function PageState({ title, message, icon, action }: { title: string; message?: string; icon?: ReactNode; action?: ReactNode }) {
  return <Paper radius={8} withBorder p={{ base: 'lg', sm: 'xl' }} className="couple-summary-card couple-page-state">
    <Stack align="center" ta="center" gap="sm">
      {icon && <ThemeIcon color="pink" radius="xl" size={52} variant="light">{icon}</ThemeIcon>}
      <Title order={2} size="h4">{title}</Title>
      {message && <Text c="dimmed" maw={500}>{message}</Text>}
      {action && <Group justify="center" className="couple-actions">{action}</Group>}
    </Stack>
  </Paper>
}
export function PageError({ title, message, retry }: { title: string; message: string; retry?: () => void }) {
  return <Alert color="red" radius={8} title={title} className="couple-page-error"><Stack gap="sm"><Text size="sm">{message}</Text>{retry && <Button variant="light" color="red" onClick={retry}>Tentar novamente</Button>}</Stack></Alert>
}

export function FilterBar<T extends string>({ children, value, options, onChange, label }: { children?: ReactNode; value: T; options: { label: string; value: T }[]; onChange: (value: T) => void; label: string }) {
  return <div className="couple-filter-bar">{children}<SegmentedControl aria-label={label} value={value} data={options} onChange={v => onChange(v as T)} /></div>
}

export function ConfirmDialog({ opened, title, children, busy, onClose, onConfirm, confirmLabel = 'Excluir' }: { opened: boolean; title: string; children: ReactNode; busy?: boolean; onClose: () => void; onConfirm: () => void; confirmLabel?: string }) {
  return <Modal opened={opened} title={title} onClose={() => { if (!busy) onClose() }} centered closeOnClickOutside={!busy} closeOnEscape={!busy}>
    <Stack>{children}<Group justify="flex-end" className="couple-actions"><Button variant="subtle" color="gray" disabled={busy} onClick={onClose}>Cancelar</Button><Button color="red" loading={busy} onClick={onConfirm}>{confirmLabel}</Button></Group></Stack>
  </Modal>
}
