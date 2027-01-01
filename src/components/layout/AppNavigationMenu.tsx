import { notifications } from '@mantine/notifications'
import { BookOpen, CalendarDays, Heart, House, Menu as MenuIcon, Plus, UserRound } from 'lucide-react'
import { Button, Drawer } from '@mantine/core'
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/auth-context'
import { signOut } from 'firebase/auth'
import { firebaseAuth } from '../../lib/firebase/client'
import { watchUserTimelineRoot } from '../../lib/timeline/queries'
import './mobile-navigation.css'


function AppMenuLogo() {
	return (
		<Link to="/" className="app-menu-logo" aria-label="Ir para a página inicial">
			<BookOpen size={21} aria-hidden="true" />
			<span>Couple Timeline</span>
		</Link>
	)
}

export function AppNavigationMenu() {
	const { user } = useAuth()
	const location = useLocation()
	const navigate = useNavigate()
	const [menuOpen, setMenuOpen] = useState(false)
	const [quickOpen, setQuickOpen] = useState(false)
	const [timelineTreeState, setTimelineTreeState] = useState<{
		userId: string
		rootId: string | null
	} | null>(null)

	const userId = user?.id
	useEffect(() => {
		if (!userId) return
		let active = true
		const unsubscribe = watchUserTimelineRoot(userId,
			rootId => { if (active) setTimelineTreeState({ userId, rootId }) },
			() => { if (active) setTimelineTreeState({ userId, rootId: null }) },
		)
		return () => { active = false; unsubscribe() }
	}, [userId])

	const handleLogout = useCallback(async () => {
		if (!window.dispatchEvent(new Event('couple-timeline:before-signout', { cancelable: true }))) return
		try {
			await signOut(firebaseAuth)
		} catch (error) {
			notifications.show({
				color: 'red',
				title: 'Não foi possível sair',
				message: error instanceof Error ? error.message : 'Tente novamente.',
			})
			return
		}

		navigate('/login')
	}, [navigate])

	const rootId = timelineTreeState && timelineTreeState.userId === user?.id
		? timelineTreeState.rootId
		: null
	const currentTimelinePath = location.pathname.match(/^\/timeline\/[^/]+/)?.[0]
	const timelinePath = rootId
		? `/timeline/${rootId}`
		: currentTimelinePath ?? '/dashboard'

	const menuItems = !user
		? [
			{ label: 'Entrar', link: '/login' },
			{ label: 'Criar conta', link: '/register' },
		]
		: [
			{ label: 'Início', link: '/dashboard' },
			{ label: 'Linha do tempo', link: timelinePath },
			{ label: 'Memórias', link: '/memorias' },
			{ label: 'Calendário', link: '/calendario' },
			{ label: 'Planos do mês', link: '/planos-do-mes' },
			{ label: 'Metas do ano', link: '/metas-do-ano' },
			{ label: 'Nossas regras', link: '/nossas-regras' },
			{ label: 'Momentos futuros', link: '/futuro' },
			{ label: 'Presentes', link: '/presentes' },
			{ label: 'Jogos', link: '/jogos' },
			{ label: 'Perfil', link: '/perfil' },
		]

	function isActive(item: { label: string; link: string }) {
		return item.label === 'Linha do tempo'
			? location.pathname.startsWith('/timeline/')
			: item.label === 'Jogos' ? location.pathname.startsWith('/jogos') : location.pathname === item.link
	}

	return (
		<>
			<header className="app-nav-header">
				<div className="app-nav-inner">
					<AppMenuLogo />
					<nav className="app-nav-primary" aria-label="Acesso rápido">
						{menuItems.slice(0, user ? 4 : 2).map((item) => (
							<Link key={item.label} to={item.link} aria-current={isActive(item) ? 'page' : undefined}>{item.label}</Link>
						))}
					</nav>
					<Button variant="subtle" className="app-nav-toggle" onClick={() => setMenuOpen(true)} aria-label="Abrir menu de navegação" aria-expanded={menuOpen} leftSection={<MenuIcon size={19} aria-hidden="true" />}>
						Menu
					</Button>
				</div>
			</header>
			{user && <nav className="couple-mobile-nav" aria-label="Atalhos inferiores">
				<Link to="/dashboard" aria-current={location.pathname === '/dashboard' ? 'page' : undefined}><House size={20}/><span>Início</span></Link>
				<Link to="/memorias" aria-current={location.pathname === '/memorias' || location.pathname.startsWith('/timeline/') ? 'page' : undefined}><Heart size={20}/><span>Memórias</span></Link>
				<button type="button" className="couple-mobile-create" onClick={() => setQuickOpen(true)} aria-expanded={quickOpen} aria-label="Criação rápida"><Plus size={23}/><span>Criar</span></button>
				<Link to="/calendario" aria-current={location.pathname === '/calendario' ? 'page' : undefined}><CalendarDays size={20}/><span>Agenda</span></Link>
				<Link to="/perfil" aria-current={location.pathname === '/perfil' ? 'page' : undefined}><UserRound size={20}/><span>Perfil</span></Link>
			</nav>}
			<Drawer opened={quickOpen && !!user} onClose={() => setQuickOpen(false)} position="bottom" title="O que vamos registrar?" size="auto" classNames={{ content: 'app-nav-drawer', title: 'app-nav-drawer-title' }}>
				<nav className="app-nav-links" aria-label="Criação rápida">
					{rootId && <Link to={`/timeline/${rootId}/novo-evento`} onClick={() => setQuickOpen(false)}>Nova memória</Link>}
					<Link to="/metas-do-ano" onClick={() => setQuickOpen(false)}>Metas anuais</Link>
					<Link to="/planos-do-mes" onClick={() => setQuickOpen(false)}>Planos do mês</Link>
					<Link to="/calendario" onClick={() => setQuickOpen(false)}>Compromissos</Link>
					<Link to="/futuro" onClick={() => setQuickOpen(false)}>Momentos futuros</Link>
				</nav>
			</Drawer>
			<Drawer opened={menuOpen} onClose={() => setMenuOpen(false)} position="right" title="Navegação" size="sm" classNames={{ content: 'app-nav-drawer', title: 'app-nav-drawer-title' }}>
				<nav className="app-nav-links" aria-label="Navegação principal">
					{menuItems.map((item) => {
						const active = isActive(item)
						return <Link key={item.label} to={item.link} onClick={() => setMenuOpen(false)} aria-current={active ? 'page' : undefined}>{item.label}</Link>
					})}
					{user && <button type="button" onClick={() => { setMenuOpen(false); void handleLogout() }}>Sair da conta</button>}
				</nav>
			</Drawer>
		</>
	)
}
