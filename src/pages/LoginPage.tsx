import {
  Anchor,
  Button,
  Container,
  PasswordInput,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import { LogIn } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../components/auth/auth-context'
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth'
import { firebaseAuth } from '../lib/firebase/client'

type LoginForm = {
  email: string
  password: string
}

export function LoginPage() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [submitting, setSubmitting] = useState(false)
  const [resetting, setResetting] = useState(false)
  const form = useForm<LoginForm>({
    initialValues: { email: '', password: '' },
    validate: {
      email: (value) => (/^\S+@\S+$/.test(value) ? null : 'Informe um e-mail válido.'),
      password: (value) => (value.length >= 6 ? null : 'Informe sua senha.'),
    },
  })

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />
  }

  async function handleSubmit(values: LoginForm) {
    setSubmitting(true)

    try {
      await signInWithEmailAndPassword(firebaseAuth, values.email.trim(), values.password)

      const nextPath =
        typeof location.state === 'object' &&
        location.state !== null &&
        'from' in location.state &&
        typeof location.state.from === 'string'
          ? location.state.from
          : '/dashboard'
      navigate(nextPath)
    } catch (error) {
      notifications.show({
        color: 'red',
        title: 'Erro ao entrar',
        message: error instanceof Error ? error.message : 'Confira e-mail e senha.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  async function handlePasswordReset() {
    if (form.validateField('email').hasError) return
    setResetting(true)
    try {
      await sendPasswordResetEmail(firebaseAuth, form.values.email.trim())
      notifications.show({ color: 'green', title: 'Recuperação de senha', message: 'Se houver uma conta com este e-mail, você receberá instruções para redefinir sua senha.' })
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : null
      if (code === 'auth/user-not-found') {
        notifications.show({ color: 'green', title: 'Recuperação de senha', message: 'Se houver uma conta com este e-mail, você receberá instruções para redefinir sua senha.' })
      } else {
        notifications.show({ color: 'red', title: 'Não foi possível solicitar a recuperação', message: 'Verifique sua conexão ou aguarde alguns minutos para tentar novamente.' })
      }
    } finally {
      setResetting(false)
    }
  }

  return (
    <Container size={500} py={{ base: 32, sm: 72 }} className="auth-page">
      <Paper className="glass-panel auth-panel" radius={8} p={{ base: 'lg', sm: 'xl' }} withBorder>
        <form onSubmit={form.onSubmit(handleSubmit)}>
          <Stack gap="lg">
            <Stack gap={4}>
              <Text className="auth-eyebrow">Um espaço para a história de vocês</Text>
              <Title order={1}>Que bom ter você aqui.</Title>
              <Text c="dimmed">Entre para rever memórias e planejar os próximos momentos.</Text>
            </Stack>
            <TextInput label="E-mail" type="email" autoComplete="email" required {...form.getInputProps('email')} />
            <PasswordInput label="Senha" autoComplete="current-password" required {...form.getInputProps('password')} />
            <Button type="button" variant="subtle" color="pink" onClick={handlePasswordReset} loading={resetting} disabled={submitting}>
              Esqueci minha senha
            </Button>
            <Button type="submit" color="pink" loading={submitting} disabled={resetting} leftSection={<LogIn size={17} />}>
              Entrar
            </Button>
            <Text size="sm" c="dimmed">
              Ainda não tem conta?{' '}
              <Anchor component={Link} to="/register" c="pink.3">
                Criar conta
              </Anchor>
            </Text>
          </Stack>
        </form>
      </Paper>
    </Container>
  )
}
