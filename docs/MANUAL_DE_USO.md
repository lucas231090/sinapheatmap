# Manual de Uso — SinapHeatmap (SINAPEYE)

> **Sistema de Eye-Tracking, Mapas de Calor, Gráficos de Fixação e Caminhos de Sacada**  
> Guia completo em português para **Administradores**, **Pesquisadores** e **Participantes de Testes**, ilustrado com **capturas reais de todas as telas do sistema**.
>
> 💡 **Versão Interativa no Navegador (pronta para GitHub Pages):** abra [`MANUAL_DE_USO.html`](./MANUAL_DE_USO.html) ou o portal [`index.html`](./index.html) para explorar o manual com filtro por perfil, galeria ampliável de screenshots reais, tour clicável das 6 etapas e playground ao vivo de Heatmap, Bolhas, Fixações e Modo Vídeo.

---

## Sumário

1. [Visão Geral do Sistema](#1-visão-geral-do-sistema)
2. [Perfis de Acesso e Permissões](#2-perfis-de-acesso-e-permissões)
3. [Acesso ao Sistema e Navegação Geral](#3-acesso-ao-sistema-e-navegação-geral)
4. [Guia do Administrador](#4-guia-do-administrador)
5. [Guia do Pesquisador](#5-guia-do-pesquisador)
   - [5.1 Página Inicial e Gestão de Experimentos](#51-página-inicial-e-gestão-de-experimentos)
   - [5.2 Criar um Novo Experimento (3 Etapas)](#52-criar-um-novo-experimento-3-etapas)
   - [5.3 Editar Experimentos](#53-editar-experimentos)
   - [5.4 Importar Experimento Externo via CSV](#54-importar-experimento-externo-via-csv)
   - [5.5 Analisar Resultados (Heatmap, Bolhas e Fixações)](#55-analisar-resultados-heatmap-bolhas-e-fixações)
6. [Guia do Participante (Quem Realiza o Teste)](#6-guia-do-participante-quem-realiza-o-teste)
7. [Perguntas Frequentes e Solução de Problemas](#7-perguntas-frequentes-e-solução-de-problemas)
8. [Checklist de Mídias (Screenshots Integrados e Vídeos Opcionais)](#8-checklist-de-mídias-screenshots-integrados-e-vídeos-opcionais)

---

## 1. Visão Geral do Sistema

O **SinapHeatmap (SINAPEYE)** é uma plataforma web para criação, aplicação e análise de experimentos de **rastreamento ocular (*eye-tracking*)** utilizando apenas uma webcam comum — sem necessidade de hardware dedicado — além de permitir a importação de coletas externas em formato CSV.

Com o sistema, é possível:

- Criar experimentos organizados em **Amostras** e **Peças** (imagens ou vídeos), com tempo de exposição e randomização imparcial (Fisher-Yates) configuráveis.
- Compartilhar um **link público** (`/test/<id>`) para que participantes realizem o teste diretamente pelo navegador, sem cadastro e sem enviar o vídeo do rosto ao servidor.
- Visualizar resultados em três formatos clássicos de análise de UX, neuromarketing e pesquisa científica:
  1. **Mapa de Calor (*Heatmap*)** — mostra onde a atenção visual se concentrou com maior intensidade.
  2. **Caminhos de Sacada (*Bubble Maps*)** — exibe a sequência numerada e simplificada do percurso do olhar.
  3. **Gráficos de Fixação (*Gaze Plots*)** — destaca os pontos onde o olho realmente parou (*fixações*), com círculos proporcionais ao tempo de permanência, setas direcionais e análise de revisitas por região.
- Alternar entre visualização **Estática** (com zoom/pan, destaque inteligente no *hover* e download em PNG) e visualização em **Vídeo** (animação quadro a quadro em 60 fps via Remotion, modo rastro/fade de 3 segundos e exportação em MP4).

> **🎬 ESPAÇO OPCIONAL PARA VÍDEO — Apresentação Geral da Plataforma**  
> **Arquivo sugerido:** `docs/assets/videos/00-visao-geral-sistema.mp4` *(duração sugerida: 45–60s)*  
> **O que gravar:** Tour rápido passando pela tela de login, painel de experimentos, link de um participante fazendo a calibração e a tela final com Heatmap, Bolhas e Fixações em ação.

---

## 2. Perfis de Acesso e Permissões

O SinapHeatmap trabalha com três papéis distintos:

| Funcionalidade | Administrador (`admin`) | Pesquisador (`researcher`) | Participante (sem login) |
|---|:---:|:---:|:---:|
| Gerenciar contas de usuários (`/admin`) | Sim | Não | Não |
| Acessar o Painel de Experimentos (`/home`) | Sim | Sim | Não |
| Criar, editar, ativar/desativar e excluir experimentos | Sim | Sim | Não |
| Importar dados externos via CSV (`/import`) | Sim | Sim | Não |
| Copiar link público de aplicação do teste | Sim | Sim | Não |
| Visualizar e exportar resultados (`/heatmap/:id`) | Sim | Sim | Não |
| Responder a um experimento via link (`/test/:id`) | Sim | Sim | Sim |

> **Observação:** Não existe cadastro aberto na tela de login. Novas contas de **Pesquisador** ou **Administrador** são criadas exclusivamente por um **Administrador** através do painel `/admin`.

---

## 3. Acesso ao Sistema e Navegação Geral

### 3.1 Fazendo Login (`/login`)

1. Acesse a URL principal do sistema (`/` ou `/login`).
2. Informe seu **E-mail** e sua **Senha**.
3. Clique em **FAZER LOGIN**.
4. Caso queira alternar entre o **Modo Claro** e o **Modo Escuro**, clique no botão circular com ícone de Sol/Lua localizado acima do formulário.

![Tela de Login do SinapHeatmap (SINAPEYE)](./assets/images/01-tela-login.png)

### 3.2 Barra Superior de Navegação

Após autenticar-se, o cabeçalho permanece visível em todas as telas internas:

- **Logotipo Sinapsense (à esquerda):** retorna rapidamente para a Página Inicial (`/home`).
- **Botão Sol / Lua:** alterna entre tema claro e tema escuro.
- **Botão de Administração (ícone de escudo — visível apenas para `admin`):** abre o Painel de Gerenciamento de Usuários (`/admin`).
- **Botão Sair (ícone de saída):** encerra sua sessão com segurança e redireciona para `/login`.

![Barra de Navegação Superior logado como Administrador](./assets/images/02-barra-navegacao.png)

---

## 4. Guia do Administrador

O **Administrador** gerencia quem pode acessar a plataforma para criar e analisar pesquisas. Além disso, possui acesso completo a todas as funcionalidades de pesquisador descritas na [Seção 5](#5-guia-do-pesquisador).

### 4.1 Acessando o Painel de Usuários (`/admin`)

1. Faça login com uma conta de perfil `admin`.
   - *Nota para implantação inicial:* o sistema cria automaticamente o primeiro administrador utilizando as variáveis de ambiente `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD`.
2. Clique no **ícone de Administração** (escudo ciano) na barra superior direita para acessar `/admin`.

![Painel do Administrador — Listagem de Usuários](./assets/images/03-admin-painel-usuarios.png)

### 4.2 Buscar Usuários

- Utilize o campo **"Buscar usuário por nome ou email..."** acima da tabela. A filtragem ocorre instantaneamente conforme você digita.

### 4.3 Criar uma Nova Conta

1. Clique no botão **Nova Conta** no canto superior direito do painel.
2. No modal exibido, preencha:
   - **Nome:** nome completo do usuário.
   - **Email:** endereço de e-mail único usado para login.
   - **Senha:** senha inicial com **no mínimo 8 caracteres**.
   - **Papel do Usuário:** selecione **Pesquisador** (`researcher`) ou **Administrador** (`admin`).
3. Clique em **Criar Conta**. Uma notificação de sucesso confirmará o cadastro e o usuário aparecerá imediatamente na tabela.

![Modal de Criação de Conta no Painel Administrativo](./assets/images/04-admin-modal-usuario.png)

### 4.4 Editar ou Excluir uma Conta

- **Editar:** clique em **Editar** na linha do usuário desejado. Você pode atualizar nome, e-mail e papel. Para manter a senha atual inalterada, **deixe o campo de senha em branco**; preencha-o apenas se quiser redefinir a senha (mínimo 8 caracteres). Clique em **Salvar**.
- **Excluir:** clique em **Excluir** e confirme na caixa de diálogo. **Atenção:** a exclusão é imediata e irreversível.

---

## 5. Guia do Pesquisador

O **Pesquisador** planeja experimentos, compartilha links com participantes, importa coletas externas e interpreta os dados visuais gerados.

---

### 5.1 Página Inicial e Gestão de Experimentos (`/home`)

Ao fazer login, você chega ao **Painel do Pesquisador** (`/home`), dividido em duas áreas:

1. **Ações Principais (topo):**
   - **Criar experimento** — abre o assistente de criação em 3 etapas (`/create`).
   - **Importar teste** — abre a tela de importação de planilhas CSV com mídia de apoio (`/import`).
2. **Tabela de Experimentos:** lista todos os testes cadastrados com até **10 itens por página**.

![Página Inicial do Pesquisador com Tabela de Experimentos](./assets/images/05-pesquisador-home.png)

#### Filtros, Busca e Ordenação

- **Busca textual:** pesquise por nome, descrição, datas, número de participantes ou status.
- **Filtro de Status:** filtre por **Todos**, **Ativos**, **Inativos** ou **Importados**.
- **Ordenação por coluna:** clique nos cabeçalhos (*Nome, Descrição, Início, Fim, Participantes, Criado por, Status*) para alternar entre ordem crescente, decrescente e padrão.
- **Limpar filtros** e **Atualizar:** restaura a listagem padrão ou recarrega os dados mais recentes do servidor.

#### Ações Disponíveis em Cada Linha da Tabela

| Ícone / Ação | O que faz | Disponível em |
|---|---|---|
| **Copiar link** (ícone de cópia) | Copia a URL pública `/test/<id>` para enviar aos participantes. | Experimentos criados |
| **Ativar / Desativar** (ícone de energia) | Controla se o link público aceita novos participantes. Verde = Ativo; Vermelho = Inativo. | Experimentos criados |
| **Ver resultados** (ícone de olho) | Abre a página de análise (`/heatmap/<id>`) com Heatmap, Bolhas e Fixações. | Criados e Importados |
| **Editar** (ícone de lápis) | Abre a edição do experimento (`/edit/<id>`). | Criados e Importados |
| **Deletar** (ícone de lixeira) | Exclui permanentemente o experimento após confirmação. | Criados e Importados |

![Detalhe das Ações na Tabela: Experimento Criado vs. Experimento Importado](./assets/images/06-tabela-acoes.png)

---

### 5.2 Criar um Novo Experimento (3 Etapas)

Clique em **Criar experimento** na página inicial para abrir o assistente em `/create`. Você pode reiniciar o formulário a qualquer momento usando o botão **Reset**.

#### Etapa 1 — Dados Básicos

Configure as informações gerais do estudo:

- **Nome \*** *(obrigatório)*: título do experimento (ex.: *"Avaliação Landing Page — Café Serra"*).
- **Data de começo** e **Data de fim**: período previsto para coleta.
- **Descrição**: objetivo, contexto ou instruções do estudo.
- **Opções de comportamento (caixas de seleção):**
  - **Mostrar a descrição no teste:** exibe o texto da descrição na tela de boas-vindas do participante.
  - **Possibilitar múltiplas testagens numa mesma sessão:** permite que um mesmo participante realize o teste mais de uma vez.
  - **Coletar gênero do participante:** adiciona pergunta obrigatória de gênero (*Feminino, Masculino, Não-binário, Outro com campo livre*) antes do início.
  - **Coletar idade do participante:** adiciona pergunta obrigatória de idade (1 a 120 anos) antes do início.
  - *Privacidade:* caso nenhuma das duas opções demográficas seja marcada, o teste é totalmente anônimo e nenhum dado pessoal (como nome ou CPF) é solicitado.

Clique em **Próximo** para avançar.

![Assistente de Criação — Etapa 1: Dados Básicos](./assets/images/07-criar-etapa1-basico.png)

#### Etapa 2 — Amostras e Peças

O SinapHeatmap organiza estímulos visuais em dois níveis hierárquicos:

- **Amostra:** um grupo ou bloco de estímulos (por exemplo: *"Amostra A — Landing Page"* e *"Amostra B — Embalagem"*). Entre uma amostra e outra, o participante recebe uma tela de **pausa para descanso ocular**.
- **Peça:** cada imagem ou vídeo individual pertencente a uma amostra, com seu próprio tempo de exibição.

**Como cadastrar Amostras (painel esquerdo):**
1. Preencha o **Nome \*** e a **Descrição** da amostra.
2. Clique em **Salvar amostra** (ou **Nova amostra** para iniciar outra).
3. Na lista abaixo, você pode clicar em qualquer amostra para editá-la, reordená-la com as setas ou excluí-la.

**Como cadastrar Peças (painel direito):**
1. Certifique-se de ter criado ao menos uma amostra.
2. Escolha a origem da mídia:
   - Clique em **Insira imagem/vídeo** para enviar um arquivo do computador, **OU**
   - Cole um link direto no campo **OU URL da imagem/vídeo**.
3. Defina o **Tempo de exposição \*** em segundos (ex.: `10` para 10 segundos).
4. Selecione a **Amostra** à qual essa peça pertence.
5. Escolha o modo de **Exibição da Imagem**:
   - **Tamanho Original:** redimensiona a mídia mantendo a proporção sem cortes (recomendado na maioria dos estudos).
   - **Preencher Tela:** expande a área de exibição conforme a tela.
6. Clique em **Salvar peça** (ou **Nova peça** para adicionar mais mídias).

Clique em **Próximo** quando todas as amostras e peças estiverem cadastradas.

![Assistente de Criação — Etapa 2: Amostras e Peças](./assets/images/08-criar-etapa2-amostras-pecas.png)

#### Etapa 3 — Organização Final

Defina em qual ordem os estímulos serão apresentados aos participantes:

- **Organizar Amostras:**
  - Use as setas nos cartões para definir a ordem manual (*Primeiro → Último*), **OU**
  - Marque **Randomizar sequência de amostras** para embaralhar automaticamente a ordem a cada novo participante (usando embaralhamento imparcial Fisher-Yates). Quando ativada, a reordenação manual fica bloqueada.
- **Organizar Peças:**
  - Selecione uma amostra nos botões de filtro e reordene suas peças manualmente, **OU**
  - Marque **Randomizar sequência de peças dentro dessa amostra**.

Clique em **Criar** para finalizar e salvar o experimento. Em seguida, basta voltar à Página Inicial, copiar o link do teste e enviar aos participantes!

![Assistente de Criação — Etapa 3: Organização Final](./assets/images/09-criar-etapa3-organizacao.png)

---

### 5.3 Editar Experimentos (`/edit/:id`)

- **Experimentos Criados:** abre o mesmo assistente em 3 etapas preenchido com os dados atuais. Ao concluir na Etapa 3, clique em **Salvar alterações**.
- **Experimentos Importados:** abre uma tela simplificada permitindo alterar o **Nome**, a **Descrição** e substituir a **imagem ou vídeo de apoio** (mantendo os dados de rastreamento já importados).

![Tela de Edição de Experimento Importado](./assets/images/10-editar-importado.png)

---

### 5.4 Importar Experimento Externo via CSV (`/import`)

Caso você já tenha coletado coordenadas de *eye-tracking* em outra ferramenta ou hardware (como Tobii ou Gazepoint), pode importá-las no SinapHeatmap:

1. Na Página Inicial, clique em **Importar teste**.
2. Informe o **Nome do experimento** e uma **Descrição** (opcional).
3. Selecione o **Arquivo CSV** contendo as coordenadas.
4. Selecione a **Imagem ou vídeo de apoio** que servirá de fundo para o mapa de calor (uma pré-visualização aparecerá imediatamente na tela).
5. Clique em **Importar experimento**. Após o envio, você será redirecionado automaticamente para a visualização de resultados (`/heatmap/<id>`).

![Tela de Importação de Experimento via CSV com Pré-visualização de Mídia](./assets/images/11-importar-csv.png)

#### Formatos Aceitos para o Arquivo CSV

O sistema suporta dois padrões de planilha CSV (tanto em pixels quanto normalizados entre `0` e `1`):

1. **Formato tabular por ponto** (delimitadores `;`, `,`, `TAB` ou `|` detectados automaticamente):
   ```csv
   sessao_id;x;y;timestamp;largura_tela;altura_tela
   participante_01;310;245;120;1280;720
   participante_01;318;248;153;1280;720
   participante_02;940;260;110;1280;720
   ```
   - Colunas obrigatórias: `x` (ou `posicao x`, `coordx`, `left`) e `y` (ou `posicao y`, `coordy`, `top`).
   - Colunas opcionais: `sessao_id` / `participante` / `nome`, `timestamp` / `tempo` / `ms`, `frame`, `largura tela` (`width`), `altura tela` (`height`).

2. **Formato legado por sessão** (uma linha por participante, colunas separadas por vírgula e coordenadas separadas por `;`):
   ```csv
   Nome,Eixo X,Eixo Y,Largura Tela,Altura Tela
   Sessao 1,310;318;940;270,245;248;260;390,1280,720
   Sessao 2,920;935;320;280,255;262;240;388,1280,720
   ```

---

### 5.5 Analisar Resultados (Heatmap, Bolhas e Fixações) (`/heatmap/:id`)

Na tabela de experimentos, clique no botão **Ver resultados** (ícone de olho) para abrir o painel de análise.

#### Barra Superior de Filtros

Antes de explorar as visualizações, selecione o recorte desejado no painel superior:

1. **Selecione a Amostra:** escolha qual bloco de estímulos deseja analisar.
2. **Selecione a Peça (Mídia):** escolha a imagem ou vídeo específico da amostra selecionada.
3. **Selecione o Participante (Sessão):**
   - **Todos os Participantes Agrupados:** combina todas as sessões simultaneamente (cada participante recebe uma cor exclusiva nas camadas de Bolhas e Fixações, exibida em uma legenda no canto superior direito).
   - **Sessão individual** (ex.: *Sessão 1 (24 anos, Feminino)*): isola apenas o olhar daquele participante.
4. **Botão "Mudar para vídeo" / "Mudar para estático":** quando a peça é uma **imagem**, você pode alternar livremente entre a visão estática consolidada e a reprodução animada em vídeo para observar a ordem temporal de leitura. *(Quando a peça já é um vídeo, o modo vídeo é ativado automaticamente.)*

![Filtros Superiores da Tela de Resultados](./assets/images/12-resultados-filtros.png)

---

#### A) Modo Estático (Imagens)

Na barra lateral esquerda (ou superior em telas menores), você controla as camadas visuais — **todas podem ser combinadas livremente**:

| Botão / Ícone | Camada / Ação | Como usar |
|---|---|---|
| **Olho** | **Mapa de Calor (*Heatmap*)** | Mostra manchas térmicas (azul → verde → amarelo → vermelho) indicando onde houve maior concentração do olhar. |
| **Círculo vazado** | **Caminhos de Sacada (*Bolhas*)** | Exibe círculos numerados conectados por linhas, simplificados via RDP ($\varepsilon = 6\text{ px}$) para remover ruído e revelar a trajetória do olhar. |
| **Alvo** | **Gráfico de Fixações (*Gaze Plot*)** | Exibe círculos detectados via I-DT cujo **tamanho é proporcional ao tempo de fixação**, numerados em ordem cronológica e ligados por **setas direcionais**. |
| **Grãos** | **Heatmap apenas nos pontos (sem rastro)** | Remove a interpolação linear entre pontos distantes e concentra o calor apenas nos vértices reais simplificados. |
| **Lupa `+` / `-` / Reset** | **Controle de Zoom e Pan** | Amplie, reduza, arraste a imagem com o mouse ou restaure o enquadramento. Círculos e textos ajustam-se automaticamente ao nível de zoom para nunca perder legibilidade. |
| **Download** | **Baixar Imagem (PNG)** | Exporta a composição atual em formato `.png` diretamente para o seu computador. |

##### Recursos Interativos de Inspeção (*Hover*)

- **Prioridade visual:** os primeiros pontos/fixações são desenhados por cima dos últimos, garantindo que o início do percurso ocular nunca fique escondido.
- **Destaque inteligente ao passar o mouse (*hover*):** ao posicionar o cursor sobre qualquer **Bolha** ou **Fixação**, todas as demais reduzem a opacidade para `12%`, deixando em evidência apenas o **elemento atual, o anterior e o próximo** do mesmo participante.
- **Cartão de informações (*Tooltip*):**
  - Em **Bolhas:** exibe número do item, tempo exato (`mm:ss.mmm`), coordenadas `(x, y)` e participante.
  - Em **Fixações:** exibe número da fixação, duração em milissegundos, intervalo de tempo, **quantidade de pontos capturados**, participante e **análise da região** (tempo total somado e quantas vezes o participante revisitou aquela mesma área num raio de 50 px, listando até 6 intervalos de passagem).

![Comparativo Real dos 3 Modos Estáticos — Heatmap, Bolhas com Hover e Fixações com Tooltip de Região](./assets/images/13-modos-estaticos-comparativo.png)

---

#### B) Modo Vídeo (Animação Temporal e Exportação MP4)

No modo vídeo, o player interativo (baseado em **Remotion** a 60 fps) reproduz o comportamento ocular segundo a segundo:

- **Camadas combináveis no topo:**
  1. **Heatmap (Olho):** vai acumulando o calor ao longo do tempo e desenha uma bolinha brilhante indicando exatamente para onde cada participante está olhando naquele instante (com interpolação sub-frame suave a 60 fps).
  2. **Bolhas (Círculo):** aparecem progressivamente conforme o olhar se desloca; a bolha mais recente ganha um anel de pulso destacado.
  3. **Fixações (Alvo):** os círculos de fixação **crescem progressivamente** enquanto o olhar permanece parado naquele ponto, parando de crescer quando o olho salta para a próxima fixação.
  4. **Apenas nos pontos (Grãos):** remove o rastro interpolado do heatmap.
  5. **Modo Fade — Rastro de 3s (Relógio/Histórico):** exibe apenas os últimos **3 segundos** de atividade ocular, fazendo pontos antigos esmaecerem suavemente até desaparecer. Ideal para vídeos longos ou dinâmicos.
- **Velocidade de Reprodução:** alterne entre `0.5x`, `1x (Normal)`, `1.5x`, `2x` e `4x`.
- **Indicador de Coleta:** informa o FPS estimado (mediana) da coleta original dos participantes.
- **Múltiplos Participantes Simultâneos:** quando *"Todos os Participantes Agrupados"* está selecionado, todos os participantes são animados simultaneamente a partir do segundo `0.0s`, cada um com sua própria cor e legenda atualizada em tempo real.
- **Baixar Vídeo (MP4):** clique no botão **Baixar** para gerar e baixar o arquivo `.mp4` (codec H.264, 60 fps) contendo exatamente as camadas e filtros selecionados. Um banner *"Renderizando vídeo no servidor..."* aparecerá durante o processamento e o download iniciará automaticamente ao concluir.

![Player do Modo Vídeo em 60 fps com Heatmap, Fixações e Modo Fade (3s) Ativos](./assets/images/14-modo-video-player.png)

---

## 6. Guia do Participante (Quem Realiza o Teste)

Esta seção pode ser compartilhada diretamente com os voluntários que vão responder ao experimento. **Não é necessário criar conta ou fazer login** — basta abrir o link recebido (`/test/<id>`).

### 6.1 Antes de Começar — Preparando o Ambiente

Para garantir uma coleta precisa e confortável, siga estas recomendações:

- **Dispositivo:** utilize um computador ou notebook com **webcam frontal** (preferencialmente Chrome, Edge ou Firefox atualizados).
- **Iluminação:** fique em um ambiente bem iluminado, com a luz vindo **de frente** para o seu rosto. Evite janelas ou lâmpadas fortes diretamente atrás de você (contra-luz).
- **Postura:** sente-se de forma confortável a cerca de **45 a 65 cm da tela**, mantendo a cabeça estável durante a calibração e a exibição das mídias.
- **Óculos:** se possível, evite reflexos fortes nas lentes (diminuir ligeiramente o brilho da tela ajuda).
- **Privacidade:** o vídeo da webcam é processado **localmente no seu próprio navegador** apenas para calcular a direção do olhar. **Nenhuma foto ou gravação do seu rosto é enviada ou salva no servidor.**

---

### 6.2 Passo a Passo das 6 Etapas do Teste

#### Etapa 1 — Boas-vindas e Dados Opcionais
1. Leia o título e a descrição do experimento (quando exibida).
2. Caso o pesquisador tenha solicitado, informe sua **idade** e/ou **gênero**. Caso contrário, o sistema informará que o teste é totalmente anônimo.
3. Clique em **Iniciar Experimento**.

![Etapa 1 — Tela de Boas-vindas e Dados Demográficos Opcionais](./assets/images/15-participante-boas-vindas.png)

#### Etapa 2 — Vídeo Tutorial
1. Assista ao vídeo curto que demonstra como posicionar o rosto e acompanhar os pontos de calibração.
2. Quando estiver pronto, clique em **Entendi, habilitar a câmera**.

![Etapa 2 — Tela do Vídeo Tutorial](./assets/images/16-participante-tutorial.png)

#### Etapa 3 — Alinhamento da Câmera
1. Aguarde o botão mudar de *"Carregando Modelos..."* para **Ativar Câmera** e clique nele.
2. Autorize o acesso à câmera na solicitação exibida pelo navegador.
3. Posicione seu rosto dentro da **marcação oval** no centro da imagem:
   - **Borda Vermelha:** rosto fora do centro, muito perto ou muito longe da câmera. Ajuste sua posição.
   - **Borda Verde:** rosto corretamente centralizado e na distância ideal!
4. Mantenha a borda verde por **3 segundos** até o botão **Posição Perfeita! Continuar** aparecer, e clique nele.

![Etapa 3 — Alinhamento Facial com Elipse Verde e Botão de Avanço](./assets/images/17-participante-alinhamento.png)

#### Etapa 4 — Calibração (13 Pontos)
Esta etapa ensina o sistema a reconhecer para onde seus olhos apontam na tela.

1. Um círculo azul aparecerá em **13 posições diferentes** (começando pelos cantos, depois bordas, quadrantes internos e centro).
2. **Sem mover a cabeça** (mova apenas os olhos!), acompanhe cada ponto conforme as mensagens no topo:
   - **"Olhe para o ponto azul..."** — encontre e fixe o olhar no círculo.
   - **"Segure o olhar..."** *(um anel giratório aparecerá ao redor do ponto)* — mantenha o olhar firme por menos de 1 segundo. Você pode piscar normalmente se precisar; o sistema ignora automaticamente momentos de piscada!
   - **"Coletado!"** *(o círculo brilha em verde)* — ponto capturado! Aguarde o próximo ponto.
3. Caso o aviso vermelho **"Câmera perdeu seu rosto!"** apareça, apenas centralize-se novamente para que a calibração retome automaticamente.

![Etapa 4 — Calibração de 13 Pontos em Andamento](./assets/images/18-participante-calibracao.png)

#### Etapa 5 — Exibição das Mídias (Experimento)
1. Antes de cada imagem ou vídeo, uma contagem regressiva aparecerá no centro da tela (**3 → 2 → 1 → !**). Olhe para o centro enquanto aguarda.
2. Observe livremente cada imagem ou vídeo exibido pelo tempo programado, procurando manter a cabeça na mesma posição da calibração.
3. Se o alerta **"Atenção: Seu rosto saiu da área de rastreio!"** aparecer no topo, reajuste sua postura para voltar ao enquadramento.
4. Ao terminar um bloco (Amostra), se houver outras amostras no experimento, aparecerá a tela **Etapa Concluída** — aproveite para piscar e descansar os olhos, e clique em **Ir para próxima amostra** quando estiver pronto.

![Etapa 5 — Contagem Regressiva e Pausa para Descanso entre Amostras](./assets/images/19-participante-execucao.png)

#### Etapa 6 — Finalização e Salvamento
1. Ao término da última mídia, sua câmera será **desligada automaticamente**.
2. Aguarde alguns instantes enquanto aparece **"Salvando seus resultados..."**.
3. Quando aparecer **"MUITO OBRIGADO POR PARTICIPAR!"**, seus dados foram registrados com sucesso e você já pode fechar a aba.
4. *(Caso ocorra alguma queda de internet durante o envio, clique no botão **Tentar novamente** sem fechar a janela.)*

![Etapa 6 — Tela de Agradecimento Final](./assets/images/20-participante-conclusao.png)

---

## 7. Perguntas Frequentes e Solução de Problemas

| Situação | Causa provável | Como resolver |
|---|---|---|
| O link `/test/:id` exibe *"Não foi possível carregar este teste ou ele está inativo"* | O experimento foi desativado na tabela inicial ou o ID está incorreto. | Peça ao pesquisador para verificar em `/home` se o status do teste está **Ativo** (botão verde). |
| O botão **Ativar Câmera** fica travado em *"Carregando Modelos..."* | O navegador ainda está baixando o modelo de visão computacional do MediaPipe ou há bloqueio de rede/CDN. | Aguarde alguns segundos com conexão ativa à internet e recarregue a página. |
| A marcação oval nunca fica verde no alinhamento | Iluminação insuficiente, contra-luz, rosto muito próximo ou muito distante. | Ilumine o rosto frontalmente e aproxime/afaste-se até que seu rosto ocupe cerca de 30% a 50% da largura da câmera. |
| A opção de **Download de Vídeo** demora um pouco | O vídeo está sendo renderizado quadro a quadro em alta qualidade (60 fps, H.264) pelo servidor Remotion. | Mantenha a aba aberta até o banner *"Renderizando vídeo no servidor..."* concluir e o download iniciar automaticamente. |
| No Gráfico de Fixações não aparecem círculos | A coleta foi muito curta ou o olhar não permaneceu estável em uma região de 50 px por pelo menos 80 ms. | Verifique a camada de **Bolhas** ou **Heatmap** para confirmar se houve pontos capturados para aquela peça/participante. |
| A imagem exportada em PNG saiu sem a camada desejada | Apenas camadas marcadas como visíveis são incluídas na composição. | Ative os toggles desejados na barra lateral antes de clicar em **Baixar imagem**. |

---

## 8. Checklist de Mídias (Screenshots Integrados e Vídeos Opcionais)

### Screenshots Reais Capturados e Integrados (`docs/assets/images/` — 20/20 Concluídos)
- [x] `01-tela-login.png` — Tela de Login (`/login`)
- [x] `02-barra-navegacao.png` — Cabeçalho superior com ícones de tema, admin e sair
- [x] `03-admin-painel-usuarios.png` — Painel `/admin` com lista de usuários
- [x] `04-admin-modal-usuario.png` — Modal de criação/edição de usuário
- [x] `05-pesquisador-home.png` — Página inicial `/home` com tabela de experimentos
- [x] `06-tabela-acoes.png` — Detalhe dos botões de ação (criado vs importado)
- [x] `07-criar-etapa1-basico.png` — Assistente Etapa 1 (Dados básicos)
- [x] `08-criar-etapa2-amostras-pecas.png` — Assistente Etapa 2 (Amostras e Peças)
- [x] `09-criar-etapa3-organizacao.png` — Assistente Etapa 3 (Organização final e randomização)
- [x] `10-editar-importado.png` — Edição de experimento importado
- [x] `11-importar-csv.png` — Página de importação `/import` com prévia de mídia
- [x] `12-resultados-filtros.png` — Filtros superiores de `/heatmap/:id`
- [x] `13-modos-estaticos-comparativo.png` — Heatmap, Bolhas (com hover) e Fixações (com tooltip) *(+ individuais `13a`, `13b`, `13c`)*
- [x] `14-modo-video-player.png` — Player de vídeo Remotion com controles e Modo Fade
- [x] `15-participante-boas-vindas.png` — Tela de boas-vindas do teste (`/test/:id`)
- [x] `16-participante-tutorial.png` — Tela do vídeo tutorial
- [x] `17-participante-alinhamento.png` — Alinhamento facial com elipse verde
- [x] `18-participante-calibracao.png` — Calibração de 13 pontos em andamento
- [x] `19-participante-execucao.png` — Contagem regressiva e pausa entre amostras
- [x] `20-participante-conclusao.png` — Tela de agradecimento final

### Vídeos Demonstrativos Opcionais (`docs/assets/videos/`)
- [ ] `00-visao-geral-sistema.mp4` — Apresentação geral da plataforma (45–60s)
- [ ] `01-fluxo-administrador.mp4` — Gestão de usuários no `/admin` (30–45s)
- [ ] `02-criar-experimento.mp4` — Criação completa de experimento em 3 etapas (1–2 min)
- [ ] `03-analise-e-exportacao-resultados.mp4` — Análise estática, modo vídeo, fade e exportação (1–2 min)
- [ ] `04-jornada-participante.mp4` — Jornada do participante do início ao fim (1 min)
