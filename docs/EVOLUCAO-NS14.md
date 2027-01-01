# NS14 — Evolução do Couple Timeline

A revisão reúne as três etapas aprovadas: estabilidade e confiabilidade, padronização visual e desempenho, e novas funcionalidades.

## Correções e integridade
- Seletor de timeline vinculada filtrado pelo mês e ano da data civil do evento, com interpretação DD/MM/AAAA. Preserva vínculo legado ao editar dentro do período original; mudar para mês incompatível limpa a seleção e avisa.
- Em telas de toque, reduz filtros, efeitos de hover, transformações e animações que podem causar repinturas dos cards. Capa de evento não desaparece enquanto fotos carregam; falha de URL tenta uma URL válida da galeria. A confirmação definitiva do problema de GPU depende de aparelho físico.
- Agenda e planos mensais sincronizados por vínculo bilateral. Alterar/remover data ou excluir item mantém os registros ainda válidos; excluir não apaga uma lembrança criada. Reabrir/confirmar plano ou momento futuro reutiliza a memória original existente.
- Comentários e reações acompanham a autorização do evento atual, inclusive se a timeline de origem for excluída.
- Mídia: preparação de gravação, verificação de commit incerto e limpeza posterior explícita. Originais copiados e objetos de operações ambíguas são preservados por segurança; não há coleta automática de lixo em produção.
- Recuperação de senha, confirmação de navegação interna com alterações não salvas e rascunho opt-in por aba/sessão. Sem persistir fotos, links ou senhas.

## Desempenho e layout
- Paginação com consulta limitada e cursor por timeline; merge estável de principal/filhas. Planos mensais consultam somente o mês selecionado; listeners realtime de timeline, agenda, planos, futuro, presentes e metas são encerrados ao sair.
- Atualização de edições concorrentes com checagem de versão. Navegação usa o vínculo da conta em vez de carregar a árvore completa; removidas consultas de fotos de fundo não renderizadas.
- Carregamento sob demanda das telas, reduzindo o bundle inicial. Componentes comuns de cabeçalho, estado vazio, erro, resumo, filtros e confirmação. Aplicados às telas de planejamento, calendário, presentes, futuro, regras e memórias. Navegação móvel com atalhos, criação rápida e ações de toque estáveis.

## Funcionalidades
- **Nosso mês:** dashboard com próximas datas, aniversário, metas, planos e memória antiga. Consultas de resumo têm limites e indicam quando há mais registros.
- **Metas:** etapas, progresso, responsável, vínculo opcional com compromisso existente. Metas antigas continuam legíveis. Excluir compromisso desvincula a meta sem apagá-la.
- **Lembretes:** opção por dispositivo, notificações com app aberto e navegador permitindo, e exportação ICS para a agenda externa. Não promete envio em segundo plano quando o app estiver fechado.
- **Memórias:** retrospectiva por ano, locais, mapa opcional, coordenadas privadas por evento, álbum e favoritos compartilhados. Sem geocodificar automaticamente os textos pessoais. Abrir o mapa externo exige ação do usuário e aviso; marcar coordenadas manualmente não carrega tiles.
- **Presentes-surpresa:** registros novos e privados do criador até confirmação de entrega; presentes antigos continuam no estado original, sem migração automática.
- **PWA:** manifesto e ícones, página offline pública; sem cache de dados/fotos de usuários no service worker.

## Publicação segura
A revisão inclui código, regras e novos índices Firestore. Antes de publicar: identificar e preservar as regras e índices já ativos, testar o delta, aguardar índices READY, compartilhar a versão nova do Worker R2 com o frontend e aguardar CI/deploy. Não publicar nem substituir dados sem autorização. Clientes antigos podem exigir atualização imediatamente após o deploy das regras de vínculo e surpresas. O plano gratuito é mantido.

O CI inclui lint/build, testes unitários com configuração sintética, regras Firestore no projeto demo, paginação no emulador e smoke com duas contas e dois tamanhos de tela. Não utilizar o script de produção para homologar esta revisão.

Validação local: 59 testes unitários, 2 testes de paginação no emulador, quatro suítes de regras e smoke de duas contas em Chromium (390 e 1280 px) aprovados. A homologação física do Android continua pendente.
