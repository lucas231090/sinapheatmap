# Fundamentos Matemáticos — SinapHeatmap (SINAPEYE)

> **Guia didático, visual e completo das tecnologias, equações e algoritmos** utilizados pelo SinapHeatmap para **Eye-Tracking via Webcam**, **Mapas de Calor (Heatmaps)**, **Gráficos de Fixação (Gaze Plots)** e **Caminhos de Sacada (Bubble Maps)**.
>
> 💡 **Versão Interativa no Navegador:** Para experimentar **8 simuladores ao vivo** (Alinhamento & Íris, Piscada/EAR animada, RANSAC clicável contra distrações, EMA Adaptativa em sinal real, Heatmap de densidade interativo (amostras / fixações), Fade de 3 segundos animado, I-DT com tooltip e RDP com destaque do pivô $d_\perp$), abra o arquivo [`FORMULAS_MATEMATICAS.html`](./FORMULAS_MATEMATICAS.html) em qualquer navegador (pronto também para exportar em PDF).

---

## 0. Antes das Fórmulas — Tecnologias e Símbolos Sem Jargão

Não é preciso conhecer programação, álgebra linear ou visão computacional para acompanhar este documento. Veja o papel de cada tecnologia nos bastidores:

| Tecnologia / Conceito | Explicação em Português Simples |
|---|---|
| **MediaPipe FaceLandmarker (Google)** | Inteligência artificial gratuita do Google que roda **diretamente no navegador** (o vídeo do rosto nunca sai do computador do participante). Em cada quadro da webcam, ela posiciona uma malha 3D com **478 pontos anatômicos** (*landmarks*) no rosto, pálpebras e centro das íris. |
| **Coordenadas Normalizadas (`0` a `1`)** | Em vez de medir em pixels (que variam entre notebooks e monitores 4K), tudo é convertido para uma escala universal de **0% a 100%** escrita entre `0,0` e `1,0`. Assim, `(0,5; 0,5)` é **sempre o centro exato da tela**, em qualquer monitor. |
| **Fixação vs. Sacada** | O olho humano **não desliza como uma câmera**. Ele dá saltos balísticos ultrarrápidos (**sacadas**, 20–50 ms) e faz pequenas paradas de foco (**fixações**, 80–500 ms). É somente nas fixações que o cérebro realmente lê e absorve o conteúdo. |
| **Mapa de densidade (KDE)** | Forma de desenhar o mapa de calor: cada amostra do olhar soma o **tempo que o olho ficou ali** numa grade, que é suavizada por um "borrão" gaussiano. A cor esquenta de **azul → verde → amarelo → vermelho** na proporção do tempo de atenção, até o ponto mais olhado (vermelho). |
| **Remotion** | Motor de vídeo programático que sincroniza o estímulo (imagem ou vídeo) com a movimentação do olhar. O player da tela roda a **60 fps**; a exportação em MP4 (H.264) roda a **30 fps**, a mesma ordem da taxa de captura da webcam. |

### Guia Rápido — Como Ler os Símbolos Matemáticos deste Documento

| Símbolo | Como ler em voz alta | Exemplo prático |
|---|---|---|
| $\sum_{k=1}^{m} x_k$ | "Soma de todos os valores de $k = 1$ até $m$" | Somar todas as coordenadas $x$ de uma fixação para calcular a média. |
| $\sqrt{a^2 + b^2}$ | "Distância em linha reta" (Teorema de Pitágoras) | Distância entre o canto interno e externo do olho (largura $W$). |
| $\| \mathbf{v} \|$ | "Comprimento (módulo) de um vetor" | Comprimento da seta entre duas fixações $A$ e $B$. |
| $|x|$ | "Valor absoluto" (ignora o sinal negativo) | $|0{,}30 - 0{,}65| = 0{,}35$. |
| $\operatorname{clamp}(v, a, b)$ | "Limitar $v$ entre o mínimo $a$ e o máximo $b$" | Se a previsão der `1,05`, `clamp` trava na borda da tela (`1,0`). |
| $\lfloor x \rfloor$ | "Arredondar para baixo" (parte inteira) | $\lfloor 95 / 30 \rfloor = 3$ pontos intermediários. |
| $\mathbf{w} \cdot \mathbf{f}$ | "Produto escalar" (multiplicar cada pista pelo seu peso e somar tudo) | $w_0 f_0 + w_1 f_1 + \dots + w_{20} f_{20}$. |
| $\operatorname{atan2}(dy, dx)$ | "Ângulo de inclinação de uma reta" (em radianos) | Inclinação lateral (*roll*) da linha que une os dois olhos. |
| $X^T$ e $M^{-1}$ | "Matriz transposta" (linhas viram colunas) e "matriz inversa" | Usadas nas equações normais da Regressão Ridge. |
| $\iff$ e $\land$ | "Se e somente se" e "E lógico" (todas as condições ao mesmo tempo) | Condição para a elipse facial ficar verde. |

### Referência Visual 1 — Como o MediaPipe "enxerga" o rosto e a íris

![Malha facial do MediaPipe destacando os olhos e a íris](./assets/math/mediapipe-face-mesh.jpg)

> **O que observar na imagem:** a malha triangular em ciano representa os 478 pontos faciais detectados pelo MediaPipe. No círculo ampliado à direita, os **4 pontos em ciano** marcam as bordas do olho (canto externo, canto interno, pálpebra superior e pálpebra inferior) e o **ponto em coral** marca o centro exato da íris. Toda a matemática do eye-tracking nasce dessas medidas.

### Referência Visual 2 — Os 3 Modos de Visualização do SinapHeatmap

![Comparação visual entre Heatmap, Gaze Plot e Bubble Map](./assets/math/visualizations-comparison.jpg)

1. **Mapa de Calor (*Heatmap* — esquerda):** responde *"Onde as pessoas olharam mais?"* — ótimo para resumir dezenas de participantes de uma vez.
2. **Gráfico de Fixações (*Gaze Plot* — centro):** responde *"Em qual ordem o olho parou e por quanto tempo?"* — círculos maiores significam paradas mais longas; setas indicam a direção do olhar.
3. **Caminho de Sacada (*Bubble Map* — direita):** responde *"Qual trajetória o olhar desenhou na tela?"* — simplifica o excesso de pontos preservando todas as curvas reais do percurso.

---

## Visão Geral do Pipeline Matemático

```mermaid
flowchart LR
    A["1. Webcam + MediaPipe\n(478 landmarks 3D)"] --> B["2. Extração de Pistas\n(21 Features + EAR + Pose)"]
    B --> C["3. Calibração 13 Pontos\n(RANSAC + Ridge + Gauss-Jordan)"]
    C --> D["4. Predição em Tempo Real\n(Freio de Piscada + EMA Adaptativa)"]
    D --> E["Coordenadas Normalizadas\n(x, y, timestamp, FPS)"]
    E --> F["Heatmap\n(Interpolação 30px + Kernel Radial)"]
    E --> G["Gaze Plot / Fixações\n(I-DT 50px/80ms + Setas)"]
    E --> H["Bubble Map / Sacadas\n(RDP ε=6px + Hit-Test)"]
```

---

## Parte 1 — Matemática do Eye-Tracking

*Arquivos de referência no código: `fe/src/hooks/useEyeTracking.js`, `fe/src/utils/eyeTrackingMath.js`, `fe/src/pages/user/steps/NTestStepCalibration.jsx` e `fe/src/pages/user/steps/NTestStepRunner.jsx`.*

### 1.1 Alinhamento Facial (Quando a Elipse Fica Verde)

O MediaPipe fornece coordenadas normalizadas $(x, y) \in [0, 1]^2$ e profundidade relativa $z$ para cada ponto do rosto:

| Estrutura | Pontos usados (IDs MediaPipe) | Para que serve |
|---|---|---|
| **Olho Direito** | Canto externo `33`, interno `133`, íris `468`, pálpebra sup. `159`, inf. `145` | Posição relativa da íris direita e abertura (EAR) |
| **Olho Esquerdo** | Canto externo `263`, interno `362`, íris `473`, pálpebra sup. `386`, inf. `374` | Posição relativa da íris esquerda e abertura (EAR) |
| **Referência Facial** | Ponta do nariz `1`, entre os olhos `168`, lateral esq. `234`, lateral dir. `454` | Centralização, distância da câmera e postura da cabeça |

Antes de calibrar ou coletar dados, o sistema valida se o rosto está centralizado e na distância adequada:

$$W_{\text{rosto,x}} = |x_{234} - x_{454}|$$

$$\text{Rosto Válido} \iff \big(0{,}35 < x_{1} < 0{,}65\big) \;\land\; \big(0{,}35 < y_{1} < 0{,}75\big) \;\land\; \big(0{,}20 < W_{\text{rosto,x}} < 0{,}60\big)$$

> **Em português simples:** a ponta do nariz precisa estar no miolo da imagem (35%–65% na horizontal, 35%–75% na vertical) e o rosto deve ocupar entre **20% e 60% da largura da câmera** — nem longe demais (olhos pequenos demais para medir com precisão), nem colado na webcam. Na tela de alinhamento (`NTestStepAlignment.jsx`), essa condição precisa permanecer verdadeira por **3 segundos consecutivos** (`timeValid > 2`) para liberar o botão verde de avanço.

---

### 1.2 Geometria Ocular e Posição Relativa da Íris

Medir onde a íris está em pixels absolutos da câmera falha assim que a pessoa se ajeita na cadeira. Por isso, o sistema mede **onde a íris está dentro da própria "moldura" do olho**, usando o **Teorema de Pitágoras** (distância euclidiana) para largura $W$ e altura $H$:

1. **Centro do olho:**
   $$C_x = \frac{x_{\text{ext}} + x_{\text{int}}}{2}, \qquad C_y = \frac{y_{\text{ext}} + y_{\text{int}}}{2}$$

2. **Largura ($W$) e Altura ($H$) do olho** (com piso mínimo $10^{-6}$ para proteger contra divisão por zero):
   $$W = \max\!\left(10^{-6},\; \sqrt{(x_{\text{ext}} - x_{\text{int}})^2 + (y_{\text{ext}} - y_{\text{int}})^2}\right)$$
   $$H = \max\!\left(10^{-6},\; \sqrt{(x_{\text{sup}} - x_{\text{inf}})^2 + (y_{\text{sup}} - y_{\text{inf}})^2}\right)$$

3. **Posição relativa da íris** (sempre por volta de $-0{,}5$ a $+0{,}5$, invariante à distância da webcam):
   $$r_X = \frac{x_{468} - C_{x,D}}{W_D}, \qquad r_Y = \frac{y_{468} - C_{y,D}}{H_D}$$
   $$l_X = \frac{x_{473} - C_{x,E}}{W_E}, \qquad l_Y = \frac{y_{473} - C_{y,E}}{H_E}$$

4. **Média binocular** (combinar os dois olhos reduz o ruído aleatório de cada detector individual):
   $$\bar{X} = \frac{r_X + l_X}{2}, \qquad \bar{Y} = \frac{r_Y + l_Y}{2}$$

> **Exemplo numérico passo a passo:** suponha que o olho direito tenha canto externo em $(0{,}375;\, 0{,}420)$, canto interno em $(0{,}425;\, 0{,}420)$ e íris em $(0{,}410;\, 0{,}417)$.
> - Centro: $C_{x,D} = \frac{0{,}375 + 0{,}425}{2} = 0{,}400$.
> - Largura: $W_D = |0{,}425 - 0{,}375| = 0{,}050$.
> - Posição relativa: $r_X = \frac{0{,}410 - 0{,}400}{0{,}050} = +0{,}20$ (+20% deslocada para a direita dentro do olho). Mesmo que o participante se afaste e $W_D$ caia para $0{,}040$, o deslocamento proporcional continuará sendo $+0{,}20$!

---

### 1.3 Detecção de Piscada — EAR (*Eye Aspect Ratio*) e Histerese

Ao piscar, a pálpebra desce sobre a íris e enganaria um rastreador simples, fazendo o olhar "despencar" artificialmente para a parte inferior da tela. Para evitar esse artefato, mede-se a razão **altura ÷ largura** do olho (**EAR**) e a sua **velocidade instantânea de queda** ($v_{\text{EAR}}$, armazenada em um histórico deslizante dos últimos **10 quadros**):

$$\text{EAR}_D = \frac{H_D}{W_D}, \qquad \text{EAR}_E = \frac{H_E}{W_E}, \qquad \overline{\text{EAR}} = \frac{\text{EAR}_D + \text{EAR}_E}{2}$$

$$v_{\text{EAR}}(t) = \overline{\text{EAR}}(t) - \overline{\text{EAR}}(t - 1)$$

```mermaid
stateDiagram-v2
    [*] --> OPEN
    OPEN --> BLINKING: EAR < 0,22 OU v_EAR < -0,018\n(Congela último olhar estável)
    BLINKING --> RECOVERING: EAR >= 0,26\n(Inicia contador = 5 frames)
    RECOVERING --> OPEN: 5 frames concluídos\n(Retoma rastreamento normal)
    BLINKING --> OPEN: Rosto perdido na câmera\n(Reseta estado e histórico)
```

> **Por que existem dois limiares diferentes (`0,22` para entrar e `0,26` para sair)?**
> Essa faixa intermediária se chama **histerese**: se um único limiar fosse usado (ex.: `0,24`), pequenas oscilações de ruído da webcam (`0,239 → 0,241 → 0,238`) fariam o sistema ficar ligando e desligando o freio de piscada dezenas de vezes por segundo. Além disso:
> - **Detecção antecipada por velocidade ($v_{\text{EAR}} < -0{,}018/\text{frame}$):** trava o olhar *antes* mesmo de a pálpebra cobrir a íris.
> - **Estabilização pós-piscada (`5 frames` ≈ 167 ms a 30 fps):** aguarda o globo ocular retornar do movimento reflexo de Bell antes de descongelar o ponto.
> - **Calibração rigorosa:** apenas quadros com $\overline{\text{EAR}} \ge 0{,}26$ entram no buffer circular de calibração (capacidade máxima de **50 frames**), garantindo que dados pré-piscada nunca contaminem o modelo.

---

### 1.4 Postura da Cabeça (*Yaw, Pitch, Roll*) e as 21 Pistas (*Features*)

Como ninguém fica 100% imóvel durante um teste, o sistema também mede os **3 giros possíveis da cabeça no espaço 3D**:

![Eixos de rotação da cabeça: Yaw, Pitch e Roll](./assets/math/head-pose-yaw-pitch-roll.jpg)

- **Yaw (Guinada — seta azul):** gesto de **dizer "NÃO"** (virar para a esquerda/direita):
  $$\text{yaw} = (z_{263} - z_{33}) \times 10$$
- **Pitch (Arfagem — seta amarela):** gesto de **dizer "SIM"** (inclinar para cima/baixo):
  $$W_{\text{face}} = \sqrt{(x_{234} - x_{454})^2 + (y_{234} - y_{454})^2}, \qquad \text{pitch} = \frac{y_{1} - y_{168}}{\max(W_{\text{face}}, 10^{-6})}$$
- **Roll (Rolagem — seta coral):** gesto de **encostar a orelha no ombro** (tombar lateralmente):
  $$\text{roll} = \operatorname{atan2}\!\big(C_{y,E} - C_{y,D},\; C_{x,E} - C_{x,D}\big)$$

> **Detalhe de engenharia matemática — Por que `headYaw` é multiplicado por `10`?**
> A profundidade $z$ retornada pelo MediaPipe tem magnitude muito menor (da ordem de $0{,}01$) do que as coordenadas relativas de íris (ordem de $0{,}1$ a $0{,}5$). Na Regressão Ridge, a penalidade $\lambda w_j^2$ pune pesos grandes — se uma variável fosse 100× menor que as outras, ela precisaria de um peso 100× maior para ter efeito, e a regularização a esmagaria perto de zero! Multiplicar por `10` coloca `yaw` na mesma escala das demais variáveis para que o modelo realmente compense giros laterais de cabeça.

#### A "Ficha de 21 Pistas" (Vetor de Features $\mathbf{f} \in \mathbb{R}^{21}$)

Como o globo ocular é uma **esfera** (e não uma tela plana), uma regressão puramente linear distorce bastante os 4 cantos da tela. Por isso, cada quadro gera um vetor polinomial com **21 variáveis**:

$$\mathbf{f} = \begin{bmatrix} 1 & l_X & l_Y & r_X & r_Y & \bar{X} & \bar{Y} & l_X^2 & l_Y^2 & r_X^2 & r_Y^2 & \bar{X}^2 & \bar{Y}^2 & l_X r_X & l_Y r_Y & \text{yaw} & \text{pitch} & \text{roll} & \bar{X}\cdot\text{yaw} & \bar{Y}\cdot\text{pitch} & \overline{\text{EAR}} \end{bmatrix}^T$$

| Grupo | Pistas | Explicação simples |
|---|---|---|
| **Base / Bias** (1) | $1$ | Ponto de partida fixo (intercepto) da equação — não penalizado no Ridge. |
| **Íris lineares** (4) | $l_X, l_Y, r_X, r_Y$ | Posição básica de cada pupila dentro do respectivo olho. |
| **Média binocular** (2) | $\bar{X}, \bar{Y}$ | Sinal combinado dos dois olhos (metade do ruído individual). |
| **Termos quadráticos** (6) | $l_X^2, l_Y^2, r_X^2, r_Y^2, \bar{X}^2, \bar{Y}^2$ | Corrigem a não-linearidade geométrica da esfera ocular nos cantos. |
| **Concordância binocular** (2) | $l_X r_X,\; l_Y r_Y$ | Reforçam o sinal quando ambos os olhos apontam juntos na mesma direção. |
| **Postura da cabeça** (3) | $\text{yaw}, \text{pitch}, \text{roll}$ | Compensam leves movimentos do pescoço durante o experimento. |
| **Interações íris × pose** (2) | $\bar{X}\cdot\text{yaw},\; \bar{Y}\cdot\text{pitch}$ | Capturam olhar extremo + leve giro de cabeça (chave para precisão nos cantos). |
| **Abertura ocular** (1) | $\overline{\text{EAR}}$ | Compensa a pálpebra baixar naturalmente quando olhamos para a base da tela. |

---

### 1.5 Calibração em 13 Pontos: Protocolo Temporal, Ridge + Gauss-Jordan e RANSAC

#### A) Grade de 13 Pontos e Isolamento Temporal
Os 13 alvos são posicionados em `5%` e `95%` (e não `10%` e `90%`) justamente para que os dados de treino cubram as bordas reais do monitor — evitando **extrapolação polinomial**, onde termos quadráticos divergem rapidamente fora da área treinada:
- **Pontos 1–4 (Cantos extremos):** `(0,05; 0,05)`, `(0,95; 0,05)`, `(0,95; 0,95)`, `(0,05; 0,95)`
- **Pontos 5–8 (Meio das bordas):** `(0,50; 0,05)`, `(0,95; 0,50)`, `(0,50; 0,95)`, `(0,05; 0,50)`
- **Pontos 9–12 (Quadrantes internos):** `(0,25; 0,25)`, `(0,75; 0,25)`, `(0,75; 0,75)`, `(0,25; 0,75)`
- **Ponto 13 (Centro):** `(0,50; 0,50)`

Em cada ponto, a máquina de estados executa 3 fases (pausando automaticamente se o rosto sair da câmera):
1. **`FINDING` (1000 ms):** tempo para o olho executar a sacada até o novo ponto azul → ao final, chama `clearFrameBuffer()` para **descartar qualquer frame do ponto anterior**.
2. **`ACCUMULATING` (800 ms):** acumula apenas frames de olho limpo ($\overline{\text{EAR}} \ge 0{,}26$, até 50 frames) e grava as amostras `(features, targetX, targetY)`.
3. **`READY` (400 ms):** feedback visual verde de confirmação antes de avançar.

#### B) Regressão Ridge + Eliminação de Gauss-Jordan com Pivoteamento Parcial
Para descobrir os dois vetores de 21 pesos ($\mathbf{w}_X$ para horizontal e $\mathbf{w}_Y$ para vertical), minimiza-se o erro quadrático com regularização $L_2$ ($\lambda = 0{,}005$, preservando o termo base $w_0$ sem penalidade):

$$\min_{\mathbf{w}} \; \sum_{i=1}^{N} \big(\mathbf{f}_i \cdot \mathbf{w} - y_i\big)^2 + \lambda \sum_{j=1}^{20} w_j^2 \quad \Longrightarrow \quad \big(X^T X + \lambda I'\big)\mathbf{w} = X^T \mathbf{y}$$

onde $I' = \operatorname{diag}(0, 1, 1, \dots, 1) \in \mathbb{R}^{21 \times 21}$.

O sistema linear $A\mathbf{w} = \mathbf{b}$ (dimensão $21 \times 21$) é resolvido pela **Eliminação de Gauss-Jordan com Pivoteamento Parcial** (`solveLinearSystem`):
- Em cada coluna $i$, escolhe-se como pivô a linha $k \ge i$ com maior valor absoluto $|A_{k,i}|$ e permutam-se as linhas — isso maximiza a estabilidade numérica em ponto flutuante.
- Se $|\text{pivô}| < 10^{-10}$, a matriz é considerada singular e o candidato é descartado com segurança (`return null`).

#### C) RANSAC Linear (Imunidade a Distrações)
Se o participante desviou o olhar por meio segundo durante a calibração, uma regressão comum seria puxada por esses *outliers*. O **RANSAC** (*Random Sample Consensus*) resolve isso em 3 passos (com *fallback* automático para Ridge puro se $N < 21$):
1. Executa **200 iterações**: em cada uma, sorteia **21 amostras distintas sem reposição** e ajusta um modelo candidato $\mathbf{w}_{\text{cand}}$ via Ridge.
2. Conta quantas medições totais concordam com esse candidato dentro da faixa de tolerância de **4% da tela** (*inliers*):
   $$\mathcal{I} = \Big\{\, i \in \{1,\dots,N\} \;\Big|\; \big|\,\mathbf{w}_{\text{cand}} \cdot \mathbf{f}_i - y_i\,\big| \le 0{,}04 \,\Big\}$$
3. Sempre que encontra um conjunto de *inliers* maior que o melhor anterior, **recalcula a Regressão Ridge usando todos os *inliers* limpos**, descartando as distrações!

---

### 1.6 Predição em Tempo Real e Suavização EMA Adaptativa

Durante a exibição das mídias (com rosto válido e olho em estado `OPEN`), cada quadro gera a previsão bruta limitada aos limites da tela $[0, 1]$:

$$\hat{x}_t = \operatorname{clamp}\!\big(\mathbf{w}_X \cdot \mathbf{f}_t,\; 0,\; 1\big), \qquad \hat{y}_t = \operatorname{clamp}\!\big(\mathbf{w}_Y \cdot \mathbf{f}_t,\; 0,\; 1\big)$$

A predição é calculada **uma vez por quadro da webcam** (~30 Hz), e não a cada quadro da tela (60–144 Hz): o laço de coleta grava uma amostra apenas quando o MediaPipe processou um quadro novo. Assim a suavização abaixo e a quantidade de amostras não dependem do monitor do participante. Durante uma piscada (estado `BLINKING`/`RECOVERING`) o ponto congelado é exibido, mas **não é gravado**, para não somar tempo de permanência falso ao último ponto antes da piscada.

Em seguida, aplica-se a **EMA Adaptativa (Média Móvel Exponencial Adaptativa)**, que varia o peso $\alpha(d)$ conforme o tamanho do deslocamento $d$:

$$d = \sqrt{(\hat{x}_t - x_{t-1})^2 + (\hat{y}_t - y_{t-1})^2}$$
$$\alpha(d) = \operatorname{clamp}\!\left(0{,}10 + \frac{d}{0{,}15}\cdot(0{,}90 - 0{,}10),\; 0{,}10,\; 0{,}90\right)$$
$$x_t = x_{t-1} + \alpha(d)\cdot(\hat{x}_t - x_{t-1}), \qquad y_t = y_{t-1} + \alpha(d)\cdot(\hat{y}_t - y_{t-1})$$

> **Exemplo numérico comparando tremor vs. sacada:**
> - **Olho fixo com micro-tremor ($d = 0{,}015$, 1,5% da tela):** $\alpha = 0{,}10 + \frac{0{,}015}{0{,}15}\cdot 0{,}80 = 0{,}18$ → o filtro absorve **82% da tremedeira** da webcam!
> - **Sacada rápida ($d = 0{,}25$, 25% da tela):** $\alpha = \operatorname{clamp}(1{,}43;\, 0{,}10;\, 0{,}90) = 0{,}90$ → acompanha **90% do salto no mesmo quadro**, praticamente eliminando atraso (*lag*)!

---

### 1.7 Randomização Imparcial, Remapeamento Multirresolução e FPS

1. **Randomização Imparcial de Amostras e Peças — Algoritmo de Fisher-Yates (`shuffleArray`):**
   Quando o pesquisador ativa a randomização na Etapa 3, o sistema embaralha a lista de trás para frente sorteando um índice $j \in \{0, \dots, i\}$ e trocando `a[i]` com `a[j]`. Diferente de truques ingênuos como `sort(() => Math.random() - 0.5)`, o Fisher-Yates garante matematicamente que cada uma das $n!$ permutações possíveis tenha exatamente a mesma probabilidade $\frac{1}{n!}$, eliminando viés de ordem ou fadiga.

2. **Normalização Multirresolução em 3 Níveis de Prioridade (`useHeatmapData.js`):**
   O heatmap reproduz **a tela em que a peça foi exibida**. A tela de referência é o tamanho de viewport mais comum entre os participantes que viram a peça (`screen_width × screen_height`); o canvas base tem $W_{\text{ref}} = 1280$ e a mesma proporção dessa tela, $H_{\text{ref}} = \operatorname{round}(1280 \cdot H_{\text{tela}} / W_{\text{tela}})$. Sessões sem tamanho de tela usam `basic.screenWidth/Height` do experimento ou `1280×720`.

   Na tela de referência, a mídia ocupa o mesmo retângulo que ocupou no teste (`calculatePresentationLayout`, mesma regra do `NTestStepRunner`):
   - **Tamanho original** (padrão): tamanho natural em px CSS, centralizado, reduzido só se não couber: $s = \min\!\left(1,\; \frac{W_{\text{tela}}}{W_m},\; \frac{H_{\text{tela}}}{H_m}\right)$.
   - **Preencher a tela** (*cover*): $s = \max\!\left(\frac{W_{\text{tela}}}{W_m},\; \frac{H_{\text{tela}}}{H_m}\right)$, com o excesso cortado nas bordas.

   O retângulo resultante (left, top, $W'$, $H'$) é usado tanto para desenhar a mídia no visualizador, no PNG e no vídeo exportado quanto para posicionar os pontos, seguindo esta prioridade:
   - **Prioridade 1 (coleta nativa atual):** usa `media_x, media_y`, a posição do olhar **relativa ao retângulo onde a mídia apareceu** na tela do participante: $x = \text{left} + \text{media}_x \cdot W'$.
   - **Prioridade 2 (sessões sem `media_x`):** reconstrói o retângulo da mídia a partir de `screen_width/height`, das dimensões naturais da mídia e do modo de exibição, e aplica a mesma reprojeção.
   - **Prioridade 3 (só coordenadas de tela):** usa `normalized_x, normalized_y` $\in [0, 1]$ $\implies x = \text{norm}_x \cdot W_{\text{ref}}$.
   - **Prioridades 4 e 5 (CSV legado):** se $x, y \in [0, 1]$, multiplica por $W_{\text{ref}}, H_{\text{ref}}$; se estiver em pixels, aplica regra de três $x = \frac{x_{\text{orig}}}{W_{\text{orig}}} \cdot W_{\text{ref}}$.

   **Olhares fora da mídia, mas dentro da tela, são mantidos** no fundo escuro, onde de fato caíram (modo tamanho original). Pontos fora da tela exibida (por exemplo, na parte cortada no modo preencher) são descartados, e não "grudados" na borda. Também são descartadas as predições com $\text{norm}_x$ ou $\text{norm}_y$ exatamente em `0` ou `1`, que são estimativas fora da tela limitadas pelo `clamp`.

   Em seguida, ajusta-se à janela do pesquisador pela escala responsiva:
   $$s = \operatorname{clamp}\!\left(\min\!\left(\frac{W_{\text{janela}}}{W_{\text{ref}}},\; \frac{H_{\text{janela}}}{H_{\text{ref}}},\; 1\right),\; 0{,}1,\; 2\right)$$

3. **Projeção Proporcional sem Distorção — *Letterbox* (`calculateContainLayout`):**
   Quando não se conhecem as dimensões da mídia nem a tela do participante (importações legadas), o PNG usa o enquadramento *contain*, que centraliza a imagem sem esticar nem cortar:
   $$s_c = \min\!\left(\frac{W_{\text{canvas}}}{W_{\text{mídia}}},\; \frac{H_{\text{canvas}}}{H_{\text{mídia}}}\right), \qquad W' = W_{\text{mídia}} \cdot s_c, \qquad H' = H_{\text{mídia}} \cdot s_c, \qquad \text{left} = \frac{W_{\text{canvas}} - W'}{2}, \qquad \text{top} = \frac{H_{\text{canvas}} - H'}{2}$$

4. **Sincronização Temporal e FPS Estimado Robusto:**
   - Para imagens, o *timestamp* usa `performance.now() - startTime`. Para vídeos, sincroniza com o relógio do player (`video.currentTime * 1000`), mantendo o olhar travado no quadro exato mesmo se houver *buffering*. Como `currentTime` só avança a cada quadro do vídeo (ex.: 25 fps), o instante entre duas mudanças é interpolado com `performance.now()` (no máximo `100 ms`, e só com o vídeo tocando), sempre de forma monotônica.
   - A taxa de amostragem exibida usa a **mediana** dos intervalos positivos $\Delta t_i = t_i - t_{i-1}$ (imune a eventuais engasgos do navegador):
     $$\text{FPS}_{\text{est}} = \operatorname{round}\!\left(\frac{1000}{\operatorname{mediana}(\Delta t_i)}\right)$$

---

## Parte 2 — Matemática dos Heatmaps (Mapas de Calor)

*Arquivos de referência: `HeatmapRenderer.jsx`, `HeatmapComposition.jsx`, `useHeatmapSessionData.js` e `heatmapUtils.js`.*

### 2.1 Peso de Cada Amostra: Tempo de Permanência

O heatmap representa **tempo de atenção**, e não quantidade de amostras. Cada amostra $k$ de uma sessão (ordenada por tempo) recebe como peso o intervalo até a amostra seguinte, limitado a $100\text{ ms}$:

$$w_k = \min\!\big(t_{k+1} - t_k,\; 100\big), \qquad w_{\text{última}} = \min\!\big(\operatorname{mediana}(\Delta t),\; 100\big)$$

- Participantes coletados a taxas diferentes (ex.: 30 Hz e 60 Hz) pesam o mesmo pelo mesmo tempo olhando.
- O teto de `100 ms` impede que lacunas (piscadas descartadas, rosto fora do quadro) inflem o último ponto antes delas.
- O peso é calculado **antes** de descartar os olhares fora da tela exibida, para que o tempo de um ponto descartado não seja transferido ao anterior.

**Sacadas não são interpoladas.** Durante uma sacada o olho não fixa nada (supressão sacádica); preencher o caminho com pontos sintéticos criava "rastros" de calor onde o participante não olhou.

- **Modo padrão:** todas as amostras reais, cada uma com peso $w_k$.
- **Modo "Apenas nas fixações":** usa os centróides das fixações I-DT (Parte 3), cada um com peso igual à duração da fixação $\Delta t$. No vídeo, a fixação em andamento pesa apenas o tempo já decorrido: $w = \min(\Delta t,\; t_{\text{ms}} - t_{\text{início}})$.

### 2.2 Densidade de Atenção (KDE em Grade)

O mapa é uma **estimativa de densidade por kernel gaussiano** (KDE), calculada numa grade com células de $c = \operatorname{round}(R / 8)$ px, onde $R = \max(10,\; 65 \cdot s)$:

1. **Acúmulo:** cada amostra soma seu peso na célula onde caiu: $G[i, j] \mathrel{+}= w_k$. Pontos fora do canvas são ignorados.
2. **Suavização:** a grade passa por um borrão gaussiano separável (horizontal e depois vertical) com $\sigma = \frac{R}{3c}$ células, de modo que o kernel cai a ~1% no raio $R$:
   $$I(x, y) = \sum_{k} w_k \cdot \exp\!\left(-\frac{(x - x_k)^2 + (y - y_k)^2}{2\,(R/3)^2}\right)$$
3. **Escala de cor:** a densidade que vira vermelho é $S = \min\big(0{,}3 \cdot \max I,\; 350\text{ ms} \cdot N_{\text{participantes}}\big)$. Toda área com pelo menos 30% da atenção máxima fica vermelha, e **0,35 segundo de permanência por participante** já basta para o vermelho, o que mantém visíveis as áreas de calor mesmo com picos isolados ou vídeos longos.
4. **Curva de intensidade:** $I_{\text{norm}} = \big(\min(1,\; I / S)\big)^{0{,}45}$. A curva de potência realça a atenção baixa e média, que numa escala linear ficaria apagada perto do pico.
5. **Cor e opacidade:** a paleta térmica (**azul → verde → amarelo → vermelho**, paradas em `0,18 / 0,42 / 0,68 / 1,0`) é indexada por $I_{\text{norm}}$. Toda área olhada tem opacidade entre `0,35` e `0,85` (bordas frias mais suaves e centros quentes bem destacados), com rampa na borda ($I_{\text{norm}} < 0{,}10$):
   $$\alpha = \min\!\left(1,\; \frac{I_{\text{norm}}}{0{,}10}\right) \cdot \big(0{,}35 + 0{,}50 \cdot I_{\text{norm}}\big)$$

> **Por que não `heatmap.js`?** A biblioteca anterior acumulava cada ponto por composição alfa e usava um teto fixo (`max = 200`, peso `50` por ponto): bastavam ~4 pontos sobrepostos para saturar em vermelho, e com milhares de amostras a tela inteira ficava vermelha. Além disso, redesenhar milhares de pontos em resolução cheia a cada quadro tornava a exportação de vídeos longos inviável.

### 2.3 Modo Vídeo, Interpolação Sub-Frame e Modo Fade (3s)

**Escala fixa no vídeo:** a escala $S$ é calculada uma única vez sobre a densidade final (todas as amostras) e mantida em todos os quadros. Assim o calor de uma área **só cresce** ao longo do vídeo e nunca "esfria" porque outra região ficou mais quente. Apenas no Modo Fade a escala acompanha a janela de 3 s.

No player **Remotion** ($\text{FPS} = 60$; na exportação MP4, $\text{FPS} = 30$), cada frame corresponde ao instante $t_{\text{ms}} = \frac{\text{frame}}{\text{FPS}}\times 1000$. Como uma webcam típica coleta a ~30 fps, o indicador brilhante do olhar calcula uma **interpolação temporal sub-frame** entre a amostra anterior $P_{\text{prev}}$ e a seguinte $P_{\text{next}}$, entregando movimento fluido a 60 fps:

$$\text{frac} = \operatorname{clamp}\!\left(\frac{t_{\text{ms}} - t_{\text{prev}}}{t_{\text{next}} - t_{\text{prev}}},\; 0,\; 1\right), \qquad x(t) = x_{\text{prev}} + \text{frac}\cdot(x_{\text{next}} - x_{\text{prev}}), \qquad y(t) = y_{\text{prev}} + \text{frac}\cdot(y_{\text{next}} - y_{\text{prev}})$$

Quando o **Modo Fade (3s)** está ativado, pontos com idade superior a `3000 ms` são descartados e os recentes decaem linearmente até evaporar:

$$\phi_k(t) = \max\!\left(0,\; 1 - \frac{t_{\text{ms}} - t_k}{3000}\right), \qquad w'_k = w_k \cdot \phi_k(t)$$

---

## Parte 3 — Matemática dos Gráficos de Fixação (Gaze Plots)

*Arquivos de referência: `heatmapUtils.js`, `GazePlot.jsx`, `AnimatedGazePlotOverlay.jsx`, `AnimatedGazePlotFixations.jsx` e `AnimatedGazePlotSaccades.jsx`.*

### 3.1 Algoritmo I-DT (*Identification by Dispersion Threshold*)

> **Analogia da "Caixinha de 50 pixels":** o algoritmo posiciona um quadrado invisível ao redor de pontos consecutivos (usando *timestamps* reais, ou fallback $i \cdot \frac{1000}{60}\text{ ms}$ se ausentes). Enquanto novos pontos couberem em uma caixa de no máximo **50 × 50 px** (norma $L_\infty$), entende-se que o olho continua fixado ali. Se a parada durar **ao menos 80 ms** com $m \ge 2$ pontos, o bloco inteiro vira **1 fixação** no seu **centroide**:

$$D(a, b) = \max\!\Big(\max_{a \le k \le b} x_k - \min_{a \le k \le b} x_k,\;\; \max_{a \le k \le b} y_k - \min_{a \le k \le b} y_k\Big) \le 50\text{ px}$$

$$\text{Fixação Válida} \iff \big(t_{b-1} - t_a \ge 80\text{ ms}\big) \;\land\; \big(m \ge 2\big), \qquad (\bar{x}, \bar{y}) = \left(\operatorname{round}\!\frac{\sum_{k=a}^{b-1} x_k}{m},\;\; \operatorname{round}\!\frac{\sum_{k=a}^{b-1} y_k}{m}\right)$$

### 3.2 Raio Proporcional, Compensação de Zoom, Setas e Revisitas

- **Raio proporcional à duração $\Delta t$** (com compensação sub-linear $\frac{1}{\sqrt{z}}$ ao zoom $z$ para os círculos nunca ficarem desproporcionais; quando todas as fixações têm a mesma duração, usa a média $\frac{R_{\min} + R_{\max}}{2}$):
  $$R_{\min} = \max\!\left(10,\; \frac{18}{\sqrt{z}}\right), \qquad R_{\max} = \max\!\left(25,\; \frac{45}{\sqrt{z}}\right) \qquad (\text{no vídeo: } 14\text{ a }38\text{ px})$$
  $$R(\Delta t) = R_{\min} + \frac{\Delta t - \Delta t_{\min}}{\Delta t_{\max} - \Delta t_{\min}}\cdot(R_{\max} - R_{\min})$$
- **Tipografia e traços inversamente proporcionais ao zoom ($1/z$):** `fontSize = max(10, 14/z)`, `strokeWidth = max(1, 2/z)`, `lineWidth = max(0.8, 1.5/z)`, `arrowSize = max(4, 6/z)`.
- **Crescimento animado no vídeo:** enquanto a fixação ocorre, $R_{\text{atual}}(t) = R(\Delta t) \cdot \min\!\left(1,\; \frac{t_{\text{ms}} - t_{\text{início}}}{\Delta t}\right)$.
- **Setas borda a borda:** usando o vetor unitário $\mathbf{u} = \frac{B - A}{\|B - A\|}$, a seta sai exatamente da borda de $A$ e chega na borda de $B$, preservando a legibilidade dos números:
  $$(x_1, y_1) = (x_A + u_x R_A,\; y_A + u_y R_A), \qquad (x_2, y_2) = (x_B - u_x R_B,\; y_B - u_y R_B)$$
- **Análise de revisitas na região (Tooltip):** soma todas as fixações do mesmo participante dentro de um raio euclidiano de $50\text{ px}$ ($\sqrt{(x_c - x_f)^2 + (y_c - y_f)^2} \le 50$), exibindo tempo total acumulado, número de passagens e os primeiros 6 intervalos `mm:ss.mmm`.

---

## Parte 4 — Matemática dos Bubble Maps (Caminhos de Sacada)

*Arquivos de referência: `heatmapUtils.js`, `BubbleCanvas.jsx`, `AnimatedBubbleOverlay.jsx` e `hoverStore.js`.*

### 4.1 Simplificação de Trajetória — Ramer-Douglas-Peucker (RDP)

> **Analogia do GPS:** uma coleta de 10 s gera ~600 pontos. O algoritmo **RDP** — o mesmo usado em mapas de GPS para simplificar estradas — liga o primeiro ponto $A$ ao último $B$ e mede a **distância perpendicular ($d_\perp$, em ângulo reto de 90°)** de cada ponto intermediário $P$ até o segmento $\overline{AB}$. Se $A = B$ ($\|\mathbf{v}\| = 0$), usa a distância euclidiana direta $\|P - A\|$.

$$\hat{\mathbf{v}} = \left(\frac{x_B - x_A}{\|\mathbf{v}\|},\; \frac{y_B - y_A}{\|\mathbf{v}\|}\right), \qquad d_{\perp}(P, \overline{AB}) = \left|\,(x_P - x_A)\,\hat{v}_y - (y_P - y_A)\,\hat{v}_x\,\right|$$

- **Se $d_{\max} > 6\text{ px}$:** preserva o ponto pivô $P_m$ (curva real do olhar) e aplica o algoritmo recursivamente nas metades $[A, \dots, P_m]$ e $[P_m, \dots, B]$.
- **Se $d_{\max} \le 6\text{ px}$:** descarta os pontos intermediários e mantém apenas $[A, B]$.

Isso remove cerca de **~70% do excesso de bolhas**, deixando o percurso limpo e fiel às mudanças de direção do olhar.

### 4.2 Zoom Responsivo e *Hit-Testing* Geométrico em 2 Passagens

- **Raio compensado ao zoom $z$:** $R_{\text{bolha}} = \max\!\left(8,\; \frac{15}{\sqrt{z}}\right)$ *(no vídeo: $12\text{ px}$, com pulso de $15{,}6\text{ px}$ no ponto mais recente)*.
- **Conversão do mouse para o canvas** (funciona sob qualquer zoom ou pan via `getBoundingClientRect()`):
  $$s_x = \frac{W_{\text{canvas}}}{\text{rect.width}}, \qquad x_{\text{canvas}} = (c_x - \text{rect.left})\cdot s_x, \qquad y_{\text{canvas}} = (c_y - \text{rect.top})\cdot\frac{H_{\text{canvas}}}{\text{rect.height}}$$
- **Detecção em 2 Passagens e Prioridade de Camadas (`hoverStore.js`):**
  1. As camadas registradas competem por prioridade: **Fixações (`priority: 2`)** têm precedência sobre **Bolhas (`priority: 1`)** quando ambas estão ativas.
  2. **Passagem 1 (acerto exato):** percorre os círculos na ordem visual de cima para baixo (lembrando que os *primeiros* pontos são desenhados por cima dos últimos!) e retorna o primeiro que satisfaz $(x_i - x_{\text{canvas}})^2 + (y_i - y_{\text{canvas}})^2 \le R_i^2$.
  3. **Passagem 2 (tolerância invariante à tela):** se o cursor passou rente sem entrar em nenhum círculo, busca o mais próximo dentro de uma margem de $\tau = 6 \cdot s_x$ unidades de canvas (sempre **6 pixels reais da tela**, independente do zoom), minimizando $\text{gap}_i = \sqrt{(x_i - x_{\text{canvas}})^2 + (y_i - y_{\text{canvas}})^2} - R_i \le \tau$.

---

## Resumo Completo das Constantes do Sistema

| Parâmetro | Valor | Onde atua |
|---|---:|---|
| Pontos de calibração | `13` pontos (`5%` / `95%`) | Calibração (`eyeTrackingMath.js`) |
| Fases por ponto de calibração | `1000 / 800 / 400 ms` | `FINDING` → `clearFrameBuffer` → `ACCUMULATING` → `READY` |
| Buffer circular de calibração | `50` frames (`EAR ≥ 0,26`) | `useEyeTracking.js` |
| Pistas faciais (*features*) | `21` variáveis | Regressão do olhar (`useEyeTracking.js`) |
| Escala de `headYaw` | `× 10` | Equilibra magnitude frente à penalidade Ridge |
| Limiares EAR (`OPEN` / `PRE_BLINK` / `CLOSED`) | `0,26` / `0,22` / `0,16` | Detecção de piscada com histerese |
| Velocidade de queda EAR / Histórico | `-0,018` / `10` frames | Travamento antecipado da piscada |
| Recuperação pós-piscada | `5` frames | Congelamento temporário após reabrir o olho |
| Regularização Ridge ($\lambda$) / Pivô mínimo | `0,005` / `10⁻¹⁰` | Evita *overfitting* e singularidade no Gauss-Jordan |
| RANSAC | `200` iterações / `4%` | Ignora distrações na calibração (fallback se $N < 21$) |
| EMA Adaptativa ($\alpha_{\min}, \alpha_{\max}, d_{\text{limiar}}$) | `0,10` / `0,90` / `0,15` | Remove tremor sem atrasar sacadas |
| Embaralhamento de estímulos | Fisher-Yates ($1/n!$) | Ordem imparcial de amostras e peças (`NTestStepRunner.jsx`) |
| Peso por amostra (Heatmap) | tempo até a próxima, máx. `100 ms` | Densidade proporcional ao tempo de atenção (`densityHeatmap.js`) |
| Raio / Célula / $\sigma$ (Heatmap) | `max(10, 65·s)` / `R/8` / `R/3` | KDE em grade (`densityHeatmap.js`) |
| Escala de cor (Heatmap) | `min(30% do pico, 350 ms × participantes)`, fixa no vídeo | Vermelho = atenção alta; nada esfria com o tempo |
| Curva / Opacidade (Heatmap) | potência `0,45` / `0,35–0,85` (rampa até `0,10`) | Destaca áreas de calor com bordas frias mais suaves |
| Largura do canvas base | `1280 px` | Altura segue a proporção da tela dos participantes (`useHeatmapData.js`) |
| Modo Fade / FPS (player / exportação) | `3000 ms` / `60 fps` / `30 fps` | Animação temporal Remotion + interpolação sub-frame |
| I-DT (Dispersão / Duração mínima / Pontos) | `50 px` / `80 ms` / `≥ 2` | Detecção de fixações (Gaze Plot) |
| Raio de revisitas na região | `50 px` | Tooltip de região no Gaze Plot (até 6 intervalos listados) |
| Tolerância RDP ($\varepsilon$) | `6 px` | Simplificação de Bubble Maps (~70% menos ruído) |
| Hit-Test (Prioridade / Tolerância) | Gaze `2` > Bolha `1` / `6 px` tela | Detecção precisa de hover sob zoom/pan (`hoverStore.js`) |

---

## Referências Externas e Leituras Recomendadas

- **Google MediaPipe — Face Landmarker:** [ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) *(documentação oficial com demonstração da malha de 478 pontos)*
- **Soukupová & Čech (2016) — Real-Time Eye Blink Detection using Facial Landmarks (EAR):** artigo que popularizou o índice *Eye Aspect Ratio*.
- **Ramer-Douglas-Peucker (com GIF animado):** [en.wikipedia.org/wiki/Ramer–Douglas–Peucker_algorithm](https://en.wikipedia.org/wiki/Ramer%E2%80%93Douglas%E2%80%93Peucker_algorithm)
- **RANSAC — Fischler & Bolles (1981):** [en.wikipedia.org/wiki/Random_sample_consensus](https://en.wikipedia.org/wiki/Random_sample_consensus)
- **Algoritmo I-DT — Salvucci & Goldberg (2000):** [dl.acm.org/doi/10.1145/355017.355028](https://dl.acm.org/doi/10.1145/355017.355028)
- **Estimativa de densidade por kernel (KDE):** [en.wikipedia.org/wiki/Kernel_density_estimation](https://en.wikipedia.org/wiki/Kernel_density_estimation)
- **Remotion (documentação oficial):** [remotion.dev/docs/](https://www.remotion.dev/docs/)
