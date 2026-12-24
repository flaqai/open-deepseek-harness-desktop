[Espelho no CNB](https://cnb.cool/hecoococ/open-deepseek-harness-desktop)

<p align="center"><img src="../../apps/desktop/src/icon.png" width="112" alt="Ícone do Open DeepSeek Harness Desktop"></p>

# Open DeepSeek Harness Desktop

<p align="center"><strong>🎉 Parabéns! A interface deste projeto agora está disponível em português do Brasil.</strong></p>

<p align="center"><strong>A edição desktop comunitária do DeepSeek Harness, pronta para usar e com segurança reforçada de dependências</strong></p>

Idiomas: [简体中文](../../README.md) · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · Português

> [!IMPORTANT]
>
> **[v0.4.0-alpha.1 já está disponível](https://github.com/flaqai/open-deepseek-harness-desktop/releases/tag/odsh-v0.4.0-alpha.1)** · [CNB](https://cnb.cool/hecoococ/open-deepseek-harness-desktop/-/releases/tag/odsh-v0.4.0-alpha.1) · [SHA256SUMS](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/SHA256SUMS)
>
> [DeepSeek Harness `dsh-v0.4.0-alpha.1`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-alpha.1) · Compatível com DeepSeek 4.1-1017 (DeepSeek-V4.1-Flash, atualização 1017).

Open DeepSeek Harness Desktop é uma distribuição independente e mantida pela comunidade do [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). Os instaladores incluem Node.js, pnpm e o runtime Harness, permitindo configurar modelos, executar sessões de código, revisar a execução, gerenciar plugins e Skills e conectar ferramentas externas ou bots IM sem preparar um ambiente de desenvolvimento.

> [!NOTE]
>
> Este repositório não é um produto oficial da DeepSeek. Ele continua em prévia; formatos de dados, políticas de compatibilidade e instalação ainda podem evoluir.

## Novidades da versão 0.4.0-alpha.1

- Integra a versão 0.4.0-alpha.1 do projeto original e permite usar várias pastas em um espaço de trabalho. Os dados essenciais são copiados antes da primeira migração. Conversas e anexos também podem entrar no backup.
- O diagnóstico pode exportar dados sem informações sensíveis ou abrir o assistente de reparo em modo de segurança. As estatísticas de uso vêm desativadas nos clientes para desktop e web.
- O Windows ARM64 tem instalador nativo e ZIP portátil. As atualizações pelo aplicativo mantêm a arquitetura atual.

## Principais recursos atuais

- **Configurações personalizáveis da comunidade**: reorganize com um toque longo, mova entre grupos e expanda ou recolha grupos próprios; redimensione separadamente a janela centralizada e sua barra lateral ou restaure as dimensões padrão.
- **Ortografia local e ações de contexto**: campos editáveis oferecem desfazer, refazer, recortar, copiar, colar, selecionar tudo e sugestões de correção. O texto selecionado pode ser copiado, adicionado como citação oficial ou usado em uma nova conversa ou conversa lateral, sem envio automático.
- **Prévia de imagens abaixo das respostas**: caminhos de imagens locais resolvidos na resposta aparecem como miniaturas abaixo dela, com prévia e localização no gerenciador de arquivos, sem procurar no histórico de execução.
- Playwright MCP e Chrome DevTools MCP vêm incluídos e usam o Chrome ou Chromium local. O Computer Use integrado usa as permissões do sistema.
- **9 idiomas de interface integrados**: chinês simplificado, inglês, japonês, coreano, alemão, francês, espanhol, português (Brasil) e russo. Altere o idioma nas configurações sem instalar um plugin de idioma.
- Espaço de conversa com largura ajustável, navegação por turnos, uso exato de Token e fila de envio.
- Importação para ambiente independente, compartilhamento direto de diretório ou início limpo.
- Descoberta de plugins com catálogo real, categorias, estado local e instalação direta.
- Diagnóstico antes da inicialização, exercícios, quarentena e recuperação para pnpm, Cordis e Loader.
- Navegação das Configurações rolável, reordenável e persistente.
- Distribuições nativas e integração desktop para Windows, macOS e Linux.

## Espaço de conversa com IA

Respostas concluídas podem recolher o processo e o System Prompt. A largura e o tamanho do texto são ajustáveis; tabelas Markdown acompanham o corpo, enquanto a navegação compacta por turnos, o uso exato de Token e o destaque contínuo de código ajudam a revisar conversas longas.

O histórico usa cartões que distinguem respostas concluídas, canceladas e interrompidas. Perguntas não enviadas permanecem ao trocar de sessão, e a próxima mensagem pode entrar na fila enquanto a sessão continua. As imagens aparecem imediatamente enquanto compressão e upload seguem em segundo plano; imagens da trilha, arquivos locais enviados e referências de arquivo ou sessão continuam válidos depois de editar o texto próximo.

## Primeira execução e ambientes independentes

Na primeira execução, o cliente verifica o diretório oficial padrão ~/.dsh. Se ele não existir ou não for compatível, você pode escolher outro diretório aceito ou criar um ambiente vazio pertencente ao Desktop.

### Importar para um ambiente independente

Configurações, credenciais, sessões, informações de workspaces, presets de Agent, Skills e conexões são copiados sem alterar a origem. Profiles, node_modules, lockfiles, runtimes de plugins, registros de quarentena/saúde e identificadores anônimos não são copiados. Os plugins são reinstalados no Profile do Desktop e as alterações posteriores ficam separadas do CLI/Web oficial. Ao criar uma cópia independente da edição oficial ou comunitária, os anexos das sessões em `attachments/v1` também são copiados. Os anexos ausentes não são adicionados automaticamente aos diretórios existentes.

### Reutilizar uma configuração do desktop comunitário

O diretório oficial ~/.dsh só pode ser importado para um ambiente independente. Diretórios com a identidade deste produto ou um registro válido de uma versão Desktop anterior podem ser reutilizados diretamente. Quando uma pasta antiga contém dados DSH reconhecíveis sem nenhum desses registros, o aplicativo pede confirmação de que ela veio de uma versão antiga do Open DeepSeek Harness Desktop. Identidades danificadas ou explicitamente estrangeiras continuam sendo recusadas para evitar o carregamento silencioso de Profiles ou plugins incompatíveis.

### Começar do zero

Cria um ambiente vazio e independente sem ler ou importar configurações, sessões ou plugins existentes.

### Escolher um diretório de dados independente

**Importar para um ambiente independente** e **Começar do zero** permitem escolher, antes de continuar, entre o local padrão gerenciado e uma pasta vazia personalizada. Essa pasta passa a ser a raiz independente do cliente; a origem não é alterada nem sincronizada. No Windows, sessões, Profiles de plugins e outros dados crescentes podem ficar em D: ou outro volume que não seja do sistema, reduzindo a pressão sobre C:.

Em **Configurações → Configurações gerais**, abra novamente o seletor de diretórios para reutilizar um diretório verificado da versão desktop da comunidade, importar dados ou começar do zero. Nesse seletor, o diretório oficial `~/.dsh` serve apenas como origem da importação. A seleção entra em vigor após a reinicialização. Se o ambiente de inicialização definir `DSH_HOME`, o botão para mudar de diretório ficará oculto.

Depois, o assistente orienta a configuração da API Key do modelo, o acesso pelo celular, bots IM como WeChat e Feishu e uma conexão opcional com Codex. Todas as etapas podem ser ignoradas e concluídas mais tarde nas Configurações.

## Descoberta, instalação e atualização de plugins

“Explorar plugins” consulta o catálogo real do Plugin Marketplace em vez de uma lista fixa. As visualizações popular e por categoria mostram Stars, downloads dos últimos 30 dias e o estado local. Um plugin pode seguir o fluxo protegido de instalação direta ou abrir no mercado completo para consulta e gerenciamento.

O catálogo obtido com sucesso fica em cache por 24 horas; trocar de categoria não baixa tudo novamente, e a atualização manual continua disponível. O estado instalado é consultado separadamente a cada abertura. Falhas de rede mostram a causa real e, quando existe cache antigo, permitem continuar com um aviso. Plugins locais mantêm identidade verificável de pacote ou repositório, permitindo que o mercado encontre a origem online e ofereça **Restaurar**; a origem local não é atualizada diretamente e precisa ser restaurada como versão online para participar das verificações normais.

## Seleção e restauração de plugins importados

A importação independente copia a configuração e a lista de restauração, nunca o node_modules antigo. Cada entrada recebe o estado **fornecido pelo cliente**, **verificando**, **disponível online**, **fonte online indisponível** ou **temporariamente impossível verificar** por rede, timeout, autenticação ou limite de requisições.

Se a fonte online estiver indisponível, o usuário pode escolher um diretório-fonte ou .tgz. O cliente valida nome do pacote, caminhos do arquivo, manifest e tamanho; diretórios são empacotados novamente com scripts de ciclo de vida desativados. Toda restauração passa por permissões de build, diagnóstico de dependências compartilhadas e quarentena quando necessário. O node_modules antigo e endereços desconhecidos ou com credenciais nunca são executados diretamente.

<p align="center"><img src="../../assets/readme/imported-plugin-restore-zh.png" width="900" alt="Verificação de fonte e restauração local de plugins importados"><br><sub>Estado da fonte, restauração online e restauração local protegida</sub></p>

## Diagnóstico super-reforçado

Plugins de terceiros compartilham o processo Node.js e o grafo de serviços Cordis do Host. Uma dependência transitiva, a forma de link do pnpm ou uma entrada antiga do Loader pode causar chamadas vazias de ferramentas, erros .prepare ou uma lista de plugins ausente antes de as Configurações abrirem.

Por isso o diagnóstico roda na composição do Profile e na camada de inicialização, não em outro plugin comum. Antes do código de terceiros, ele lê manifest, pnpm-lock.yaml, configurações do Workspace, ordem dos Bundles, grafo realmente instalado e runtime compartilhado da instalação atual.

### Da quarentena na inicialização à correção executável

A proteção acompanha a inicialização e a interface principal: primeiro a camada de boot identifica e remove o plugin incompatível, depois o cliente informa claramente o que foi isolado, e o Diagnóstico apresenta a causa, a versão original e ações concretas de atualização ou desinstalação.

<p align="center"><img src="../../assets/readme/diagnostics-startup-quarantine-zh.png" width="900" alt="dsh-font incompatível sendo isolado na inicialização"><br><sub>Detectar e isolar um plugin incompatível durante a inicialização</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-quarantine-notice-zh.png" width="900" alt="Aviso de plugins isolados após a inicialização"><br><sub>Entrar com segurança na interface e mostrar exatamente o que foi isolado</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-repair-guidance-zh.png" width="900" alt="Diagnóstico mostra causa e ações de reparo"><br><sub>Mostrar causa, versão, origem anterior e opções de recuperação</sub></p>

Context, Service e Symbol do Cordis dependem da identidade física do módulo, não apenas da versão. Duas cópias de @deepseek-ai/cordis ou dsh-tools na mesma versão, mas em real paths diferentes, continuam sendo instâncias JavaScript distintas. A inspeção percorre cada plugin raiz, dependências diretas e transitivas, intervalos declarados e caminhos resolvidos; peerDependencies válidos não são sinalizados.

São verificados singletons do Host, consistência de Profile/lockfile, Bundles órfãos ou duplicados, plugins fantasmas, Store do pnpm, instalações incompletas, allowBuilds, permissões de prepare e deduplicação peer.

A ordem é **inspeção somente leitura → convergência sem perda → instalar apenas o necessário → reverificar real paths → colocar em quarentena se necessário**. Um Profile saudável não executa pnpm. Overrides gerenciados link: são usados apenas com intervalo compatível e nunca reduzem minimumReleaseAge nem substituem allowBuilds: false. O sucesso do pnpm não basta: a inicialização só continua após caminhos físicos e Loader estarem consistentes.

Se a convergência segura não puder ser comprovada, apenas o plugin raiz responsável é removido das dependências ativas e da ordem de Bundles. Especificação, versão, cadeia, motivo e data são preservados. A quarentena termina somente quando o pacote sai fisicamente do Profile, os Hosts compartilhados apontam para cópias canônicas e a reinspeção passa. Assim, o cliente explica quem falhou, por quê, qual proteção foi aplicada e o próximo passo.

Diagnóstico mostra o plugin responsável, sua versão, o motivo da quarentena e um resumo da cadeia de dependências. O usuário pode religar e tentar a recuperação, aprovar o item de build identificado, procurar uma atualização compatível no mercado ou desinstalar por completo. O plugin só retorna ao runtime depois de passar novamente pela inspeção.

### Centro de exercícios de diagnóstico

As versões de desenvolvimento e instalada incluem amostras offline para reproduzir cópias Host paralelas, Bundles órfãos, módulos ausentes, Patch inválidos, Loader duplicados, falhas de ciclo de vida, permissões de build bloqueadas e reparos interrompidos. Os cenários escolhidos são executados em sequência e exibem o cenário e a etapa atuais, cenários restantes, resultado e duração. O alvo isolado não altera o Profile do usuário; o modo avançado no Profile ativo restaura e reinspeciona ao terminar. Se uma recuperação limpa não puder ser comprovada, os plugins não reiniciam; resumos JSON e texto anonimizados são salvos e o relatório JSON pode ser exportado.

<p align="center"><img src="../../assets/readme/diagnostics-lab-sandbox-zh.png" width="900" alt="Cenários isolados do centro de exercícios"><br><sub>Alvo isolado: exercitar falhas sem alterar o Profile do usuário</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-lab-live-profile-zh.png" width="900" alt="Modo avançado no Profile ativo"><br><sub>Profile ativo avançado: verificar quarentena, recuperação e reinspeção</sub></p>

> [!CAUTION]
>
> Nesta versão, não há garantia de que o exercício no Profile real seja concluído com sucesso. Faça backup da configuração ou use um diretório de dados isolado antes de executá-lo, pois há risco significativo de falha do aplicativo. Não use esse modo em produção. Se um teste real for indispensável, ative apenas um cenário por vez.

## Seleção de texto e menu de contexto

Selecionar texto somente leitura em conversas, saída de ferramentas, detalhes ou prévias de arquivos mostra uma barra horizontal. Clicar com o botão direito na seleção abre um menu vertical arredondado.

- **Copiar** para a área de transferência.
- **Perguntar em uma nova conversa**: cria uma conversa com a seleção na área oficial de citações, sem enviar automaticamente.
- **Adicionar à conversa**: adiciona a seleção à área de citações da conversa atual e preserva o rascunho.
- **Perguntar em uma conversa lateral**: abre uma conversa separada na barra lateral direita com a seleção citada, preservando a conversa principal.

Campos editáveis têm um menu próprio com desfazer, refazer, recortar, copiar, colar, selecionar tudo, controle da verificação ortográfica local e sugestões disponíveis. Windows/Linux incluem dicionários; macOS usa a correção do sistema. O texto não é enviado a IA nem a um serviço externo de correção. Respostas somente leitura não oferecem correções que alterem o texto original.

<p align="center">
  <strong>Barra de seleção</strong><br>
  <img src="../../assets/readme/selection-toolbar-zh.png" width="900" alt="Barra horizontal após selecionar texto">
</p>

<p align="center">
  <strong>Menu de contexto</strong><br>
  <img src="../../assets/readme/selection-context-menu-zh.png" width="900" alt="Menu vertical ao clicar com o botão direito">
</p>

## Recursos experimentais

**Configurações → Ferramentas e capacidades** oferece Browser Use, Computer Use e Auto review. Conectores e dependências de Playwright MCP, Chrome DevTools MCP estão incluídos para configuração offline; outros backends, como Stagehand e Cua Driver MCP, são instalados sob demanda. Na primeira configuração, havendo um navegador local e nenhuma escolha anterior, Playwright é selecionado. Escolhas existentes e estados explicitamente desativados são preservados; os serviços só iniciam nas sessões relevantes. A ausência de Chrome/Chromium local gera uma orientação de instalação. Esses recursos continuam experimentais. O Computer Use integrado vem ativado no macOS e no Windows. Ele pode ser desativado nos ajustes dos plugins integrados. Os drivers existentes continuam em uso quando estão ativados e disponíveis.

## Experiência desktop

- Execução na bandeja, saída completa e reinício rápido pela barra de menus do macOS ou bandeja do Windows/Linux.
- Notificações de falha e recuperação, acesso ao log fixo do Harness e ajuda após 15 segundos de espera.
- Verificação de Release, progresso de download, validação de SHA256SUMS e abertura do instalador nas Configurações gerais.
- Registro e remoção seguros do comando dsh incluído no PATH do sistema.
- Barra de título personalizada no Windows/Linux, comportamento nativo no macOS e escrita limitada na área de transferência.
- Codex e Claude Code são instalados sob demanda em **Configurações → Ferramentas externas**, não incluídos nos instaladores.

### Plugins predefinidos

O instalador contém dez presets incluídos como arquivos locais com integridade verificada: Plugin Marketplace, dsh-im, `dsh-pocket`, `@agents-anywhere/dsh-bridge-next`, `@ychris12138/dsh-usage-stats`, `dsh-mermaid`, `dsh-whale-widget`, `@weibaohui/skills-management`, `@dsh-plugins/mcp-panel` e `dsh-context`. Agents Anywhere fica desativado até o usuário ativá-lo explicitamente. Smooth Stream não faz parte dos presets de inicialização. `dsh-font` é fornecido apenas como exemplo para exercícios de diagnóstico. Se o usuário desinstalar um preset, o cliente não o reinstala automaticamente.

#### Agradecimentos aos plugins predefinidos

Agradecemos aos autores e mantenedores dos dez presets incluídos atuais: [`dshmarket`](https://github.com/dsh-market/dsh-market), [`@xmanrui/dsh-im`](https://github.com/xmanrui/dsh-im), [`dsh-pocket`](https://github.com/shaobeichen/dsh-pocket), [`@agents-anywhere/dsh-bridge-next`](https://github.com/anywhere-labs/Agents-Anywhere/tree/main/dsh-bridge-next), [`@ychris12138/dsh-usage-stats`](https://github.com/Ychris12138/dsh-usage-stats), [`dsh-mermaid`](https://github.com/MrmoLabs/dsh-mermaid), [`dsh-whale-widget`](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget), [`@weibaohui/skills-management`](https://github.com/weibaohui/skills-management), [`@dsh-plugins/mcp-panel`](https://github.com/seanchen88/dsh-pluginHive/tree/0998f5ac4e730d6c709e0638441892dab172c57e/packages/mcp-panel), [`dsh-context`](https://github.com/bowenliang123/dsh-context). O painel MCP vem do subpacote MCP de dsh-pluginHive; Bridge aponta para o subdiretório correspondente de Agents Anywhere. Este projeto oferece integração desktop e distribuição com verificação de integridade; código, recursos, licenças e manutenção pertencem aos projetos originais. Também agradecemos aos mantenedores de Playwright MCP, Chrome DevTools MCP e Cua Driver pelas dependências incluídas.

As instalações e configurações existentes do Pocket são preservadas na atualização; o Pocket pode ser desinstalado manualmente pelo gerenciamento de plugins.

<p align="center"><img src="../../assets/readme/preset-im-robot-zh.png" width="900" alt="Conectar WeChat e outros bots IM pelo dsh-im"><br><sub>Bots IM: WeChat, Feishu, DingTalk, WeCom, QQ, Slack, Telegram, Discord e WhatsApp</sub></p>

Durante uma atualização sobre a instalação existente, o cliente compara o registro, a dependência, o Bundle e a versão real do pacote. Apenas versões antigas gerenciadas pelo Desktop são atualizadas de forma transacional; versões de usuário mais novas, fontes personalizadas, remoções explícitas e versões fixadas por snapshot são preservadas. **Restaurar** só é necessário para mudar explicitamente para a origem registry online.

<p align="center"><img src="../../assets/readme/preset-plugin-restore-online-zh.png" width="900" alt="Restaurar presets locais como versões online"><br><sub>Use Restaurar ao mudar para a origem registry online</sub></p>

### Navegação personalizável das Configurações

Mantenha uma entrada das Configurações pressionada por 200ms para reorganizá-la, movê-la entre grupos ou deixá-la independente. Grupos personalizados podem ser expandidos ou recolhidos, nomes longos quebram linha e marcadores distintos mostram o destino da inserção. As linhas abrem espaço durante o movimento e o layout final é salvo. Arraste as bordas da janela para redimensioná-la dentro dos limites, mantendo-a centralizada; um divisor separado ao lado da barra de rolagem ajusta a largura lateral. O menu das Configurações restaura as dimensões padrão. A barra de rolagem só engrossa quando o mouse está sobre sua coluna e não funciona como alça de redimensionamento. O cabeçalho abre logs e configuração. No Windows/Linux, título e conteúdo Harness usam visualizações nativas separadas.

<p align="center"><img src="../../assets/readme/settings-navigation-reorder-zh.png" width="900" alt="Ilustração de ordenação de uma interface anterior das Configurações"><br><sub>Ilustração anterior; a interface atual oferece toque longo, grupos e redimensionamento</sub></p>

## Temas e fundos

Suporta sistema, claro, escuro e oito temas de produto, oito ilustrações integradas e fundos locais PNG/JPEG/WebP. Imagens personalizadas permanecem no armazenamento local do navegador e não são enviadas ao modelo.

<table><tr><th width="50%">Temas</th><th width="50%">Fundos</th></tr><tr><td align="center"><img src="../../assets/readme/theme-settings-en.png" alt="Configurações de temas"></td><td align="center"><img src="../../assets/readme/background-settings-en.png" alt="Configurações de fundos"></td></tr></table>

## Download e instalação

Baixe o pacote adequado em [GitHub Releases](https://github.com/flaqai/open-deepseek-harness-desktop/releases/tag/odsh-v0.4.0-alpha.1).

| Sistema | Arquitetura | Pacote |
| --- | --- | --- |
| macOS | Apple Silicon arm64 | DeepSeek-Harness-macos-arm64.dmg |
| macOS | Intel x64 | DeepSeek-Harness-macos-x64.dmg |
| Windows | x64 | [`DeepSeek-Harness-windows-x64.exe`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-x64.exe) / [`.zip`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-x64.zip) |
| Windows | arm64 | [`DeepSeek-Harness-windows-arm64.exe`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-arm64.exe) / [`.zip`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-arm64.zip) |
| Linux | Debian / Ubuntu x64 | DeepSeek-Harness-linux-x64.deb |
| Linux | Fedora / RHEL x64 | DeepSeek-Harness-linux-x64.rpm |

Verifique os arquivos com SHA256SUMS. Builds macOS usam assinatura ad-hoc e não são notarizados; se o Gatekeeper bloquear, use **Ajustes do Sistema → Privacidade e Segurança → Abrir Mesmo Assim**. O Windows pode exibir aviso de reputação para builds novos ou sem assinatura.

Se o Release escolhido oferecer `DeepSeek-Harness-windows-x64.zip` ou `DeepSeek-Harness-windows-arm64.zip`, extraia todo o arquivo em uma pasta separada e execute `Open DeepSeek Harness Desktop.exe`. A versão ZIP dispensa instalação, não cria registros de instalação nem registra PATH automaticamente. Configurações e histórico continuam no diretório padrão de dados do usuário e não acompanham a pasta ZIP. Não extraia o ZIP sobre uma instalação existente. O `0.2.2-rc.5` publicado também oferece o ZIP para Windows.

Excluir manualmente a pasta do programa antigo pode deixar registros que bloqueiam a reinstalação. A ferramenta geral de reparo está em [`tools/windows-install-repair/`](../../tools/windows-install-repair/README.md); builds Windows que a incluem também a fornecem em `resources/support/windows-install-repair/` dentro da pasta do programa. Ela verifica os registros deste aplicativo e, após sua confirmação, faz backup antes do reparo; não exclui configurações, histórico ou arquivos do programa.

## Executar a partir do código-fonte

Instale Node.js ^22.19.0 ou 24+ e pnpm 11.7.0:

    git clone https://github.com/flaqai/open-deepseek-harness-desktop.git
    cd open-deepseek-harness-desktop
    pnpm install
    pnpm run build
    pnpm run dev:desktop

Para iniciar apenas a versão web a partir do código-fonte, use `pnpm dsh web`. Ela usa `DSH_HOME`, geralmente `~/.dsh` quando a variável não está definida. O aplicativo desktop instalado usa o diretório selecionado no momento. Os dados importados não são sincronizados com a origem.

## Segurança, comunidade e licença

O renderer desativa integração Node e ativa context isolation e sandbox do Chromium. A navegação é limitada à origem loopback exata do Harness; não há bridge genérica para comandos, arquivos ou URLs arbitrários. Armazene API Keys no serviço de credenciais do Harness.

- [Guia do usuário](../../docs/user/guide/index.md), [guia de plugins](../../docs/user/develop/framework/index.md), [guia de Skills](../../docs/subsystems/skills.md)
- Bugs e sugestões: [GitHub Issues](https://github.com/flaqai/open-deepseek-harness-desktop/issues)
- Upstream: [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)

Open DeepSeek Harness Desktop é disponibilizado sob a [Licença MIT](../../LICENSE). Licenças de terceiros estão em [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md).

## Agradecimentos

Os dez presets incluídos atuais e seus links estão em “Agradecimentos aos plugins predefinidos” acima. DSH Smooth Stream não é mais um preset de inicialização atual; também agradecemos ao autor pela contribuição anterior. Agradecemos ainda aos [mantenedores de DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) e aos projetos [OpenAI Codex](https://github.com/openai/codex) e [Claude Code](https://github.com/anthropics/claude-code).

## Friends

- [DSHFind](https://dshfind.com/zh) — comunidade chinesa de aprendizado e compartilhamento sobre DeepSeek Harness.
