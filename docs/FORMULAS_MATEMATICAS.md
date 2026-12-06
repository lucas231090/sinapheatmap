# Fundamentos Matemáticos — SinapHeatmap (SINAPEYE)

> **Guia didático e visual das tecnologias, fórmulas e algoritmos** utilizados pelo SinapHeatmap para **Eye-Tracking via Webcam**, **Mapas de Calor (Heatmaps)**, **Gráficos de Fixação (Gaze Plots)** e **Caminhos de Sacada (Bubble Maps)**.
>
> 💡 **Versão Interativa no Navegador:** Para interagir com **5 simuladores ao vivo** (abrir/fechar o olho no EAR, testar a suavização EMA, ajustar o I-DT, mover a tolerância do RDP e ver o Fade de 3 segundos), abra o arquivo [`FORMULAS_MATEMATICAS.html`](./FORMULAS_MATEMATICAS.html) em qualquer navegador (pronto também para salvar como PDF).

---

## 0. Antes das Fórmulas — As Tecnologias Explicadas Sem Jargão

Não é preciso conhecer programação ou visão computacional para entender este documento. Veja o que faz cada peça usada nos bastidores:

| Tecnologia / Conceito | Explicação em Português Simples |
|---|---|
| **MediaPipe FaceLandmarker (Google)** | Inteligência artificial gratuita do Google que roda **direto no navegador** (o vídeo do seu rosto nunca é enviado ao servidor). Ela analisa cada quadro da webcam e posiciona uma "malha invisível" com **478 pontos anatômicos 3D** (*landmarks*) no rosto, pálpebras e centro das íris. |
| **Coordenadas Normalizadas (`0` a `1`)** | Em vez de medir em pixels (que mudam de um notebook para uma TV 4K), o sistema converte tudo para uma escala de **0% a 100%** escrita entre `0,0` e `1,0`. Assim, `0,5` é **sempre o centro exato da tela**, em qualquer monitor. |
| **Fixação vs. Sacada** | O olho humano **não desliza como uma câmera**. Ele dá saltos ultrarrápidos chamados **sacadas** e faz pequenas paradas de foco chamadas **fixações** (80 ms a 500 ms). É somente nas fixações que o cérebro realmente lê e absorve o conteúdo. |
| **`heatmap.js`** | Biblioteca que pinta o mapa de calor como um "spray transparente": cada ponto olhado adiciona uma camada suave; onde vários olhares se sobrepõem, a cor esquenta de **azul → verde → amarelo → vermelho**. |
| **Remotion (60 fps)** | Motor de vídeo programático que desenha **60 quadros por segundo** sincronizando o estímulo (imagem ou vídeo) com a movimentação do olhar — tanto no player da tela quanto no download em MP4. |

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
    A["1. Webcam + MediaPipe\n(478 pontos no rosto)"] --> B["2. Pistas Oculares\n(21 Features + EAR + Pose)"]
    B --> C["3. Calibração 13 Pontos\n(RANSAC + Ridge Regression)"]
    C --> D["4. Predição em Tempo Real\n(Freio de Piscada + EMA)"]
    D --> E["Coordenadas Normalizadas\n(x, y, timestamp)"]
    E --> F["Heatmap\n(Interpolação + Kernel Radial)"]
    E --> G["Gaze Plot / Fixações\n(Algoritmo I-DT + Raio)"]
    E --> H["Bubble Map / Sacadas\n(Ramer-Douglas-Peucker)"]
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

Antes de calibrar ou coletar dados, o sistema valida se o rosto está centralizado e na distância certa:

$$W_{\text{rosto,x}} = |x_{234} - x_{454}|$$

$$\text{Rosto Válido} \iff \big(0{,}35 < x_{1} < 0{,}65\big) \;\land\; \big(0{,}35 < y_{1} < 0{,}75\big) \;\land\; \big(0{,}20 < W_{\text{rosto,x}} < 0{,}60\big)$$

> **Em português simples:** o nariz precisa estar no miolo da câmera (35%–65% horizontal, 35%–75% vertical) e a largura do rosto deve ocupar entre **20% e 60% da imagem** — nem longe demais (olhos pequenos demais para medir), nem colado na webcam.

---

### 1.2 Geometria Ocular e Posição Relativa da Íris

Medir onde a íris está em pixels absolutos da câmera falha assim que a pessoa se ajeita na cadeira. Por isso, o sistema mede **onde a íris está dentro da própria "moldura" do olho**, usando o clássico **Teorema de Pitágoras** (distância euclidiana) para largura $W$ e altura $H$:

1. **Centro do olho:**
   $$C_x = \frac{x_{\text{ext}} + x_{\text{int}}}{2}, \qquad C_y = \frac{y_{\text{ext}} + y_{\text{int}}}{2}$$

2. **Largura ($W$) e Altura ($H$) do olho** (com piso mínimo $10^{-6}$ para nunca dividir por zero):
   $$W = \max\!\left(10^{-6},\; \sqrt{(x_{\text{ext}} - x_{\text{int}})^2 + (y_{\text{ext}} - y_{\text{int}})^2}\right)$$
   $$H = \max\!\left(10^{-6},\; \sqrt{(x_{\text{sup}} - x_{\text{inf}})^2 + (y_{\text{sup}} - y_{\text{inf}})^2}\right)$$

3. **Posição relativa da íris** (sempre por volta de $-0{,}5$ a $+0{,}5$, independente da distância da webcam):
   $$r_X = \frac{x_{468} - C_{x,D}}{W_D}, \qquad r_Y = \frac{y_{468} - C_{y,D}}{H_D}$$
   $$l_X = \frac{x_{473} - C_{x,E}}{W_E}, \qquad l_Y = \frac{y_{473} - C_{y,E}}{H_E}$$

4. **Média binocular** (combinar os dois olhos reduz o ruído individual pela metade):
   $$\bar{X} = \frac{r_X + l_X}{2}, \qquad \bar{Y} = \frac{r_Y + l_Y}{2}$$

> **Exemplo numérico:** se o centro do olho direito está em $0{,}40$, a largura do olho é $0{,}05$ e a íris está em $0{,}41$, então $r_X = \frac{0{,}41 - 0{,}40}{0{,}05} = +0{,}20$ (20% deslocada para a direita dentro do olho).

---

### 1.3 Detecção de Piscada — EAR (*Eye Aspect Ratio*)

Ao piscar, a pálpebra desce sobre a íris e enganaria um rastreador simples, fazendo o olhar "cair" para baixo. Para evitar isso, mede-se a razão **altura ÷ largura** do olho (**EAR**) e a velocidade com que a pálpebra fecha entre um quadro e outro:

$$\text{EAR}_D = \frac{H_D}{W_D}, \qquad \text{EAR}_E = \frac{H_E}{W_E}, \qquad \overline{\text{EAR}} = \frac{\text{EAR}_D + \text{EAR}_E}{2}$$

$$v_{\text{EAR}}(t) = \overline{\text{EAR}}(t) - \overline{\text{EAR}}(t - 1)$$

```mermaid
stateDiagram-v2
    [*] --> OPEN
    OPEN --> BLINKING: EAR < 0,22 OU v_EAR < -0,018\n(Congela último olhar estável)
    BLINKING --> RECOVERING: EAR >= 0,26\n(Aguarda 5 frames de estabilização)
    RECOVERING --> OPEN: 5 frames concluídos\n(Retoma rastreamento normal)
```

> **Analogia do "Freio de Piscada":** assim que a pálpebra começa a fechar ($\overline{\text{EAR}} < 0{,}22$ ou queda mais rápida que $-0{,}018$ por frame), o sistema **congela** a posição do olhar onde a pessoa estava olhando antes de piscar. Ao reabrir ($\overline{\text{EAR}} \ge 0{,}26$), espera mais **5 frames** antes de retomar. Além disso, a calibração **só aceita quadros com olho claramente aberto** ($\overline{\text{EAR}} \ge 0{,}26$).

---

### 1.4 Postura da Cabeça (*Yaw, Pitch, Roll*) e as 21 Pistas (*Features*)

Como ninguém fica 100% imóvel durante um teste, o sistema também mede os **3 giros possíveis da cabeça no espaço 3D**:

![Eixos de rotação da cabeça: Yaw, Pitch e Roll](./assets/math/head-pose-yaw-pitch-roll.jpg)

- **Yaw (Guinada — seta azul):** gesto de **dizer "NÃO"** (virar para a esquerda/direita).
  $$\text{yaw} = (z_{263} - z_{33}) \times 10$$
- **Pitch (Arfagem — seta amarela):** gesto de **dizer "SIM"** (inclinar para cima/baixo).
  $$W_{\text{face}} = \sqrt{(x_{234} - x_{454})^2 + (y_{234} - y_{454})^2}, \qquad \text{pitch} = \frac{y_{1} - y_{168}}{\max(W_{\text{face}}, 10^{-6})}$$
- **Roll (Rolagem — seta coral):** gesto de **encostar a orelha no ombro** (tombar lateralmente). A função $\operatorname{atan2}$ apenas calcula o ângulo de inclinação da linha que une os dois olhos:
  $$\text{roll} = \operatorname{atan2}\!\big(C_{y,E} - C_{y,D},\; C_{x,E} - C_{x,D}\big)$$

#### A "Ficha de 21 Pistas" (Vetor de Features)

Como o globo ocular é uma **esfera** (e não uma tela plana), uma equação simples em linha reta erra bastante nos cantos. Por isso, a cada frame o sistema monta uma ficha com **21 pistas**:

$$\mathbf{f} = \begin{bmatrix} 1 & l_X & l_Y & r_X & r_Y & \bar{X} & \bar{Y} & l_X^2 & l_Y^2 & r_X^2 & r_Y^2 & \bar{X}^2 & \bar{Y}^2 & l_X r_X & l_Y r_Y & \text{yaw} & \text{pitch} & \text{roll} & \bar{X}\cdot\text{yaw} & \bar{Y}\cdot\text{pitch} & \overline{\text{EAR}} \end{bmatrix}^T$$

| Grupo | Pistas | Explicação simples |
|---|---|---|
| **Base / Bias** (1) | $1$ | Ponto de partida fixo da equação. |
| **Íris lineares** (4) | $l_X, l_Y, r_X, r_Y$ | Posição básica de cada pupila. |
| **Média binocular** (2) | $\bar{X}, \bar{Y}$ | Sinal combinado dos dois olhos (mais limpo). |
| **Termos quadráticos** (6) | $l_X^2, l_Y^2, r_X^2, r_Y^2, \bar{X}^2, \bar{Y}^2$ | Corrigem a curvatura do globo ocular nos cantos extremos. |
| **Concordância binocular** (2) | $l_X r_X,\; l_Y r_Y$ | Reforçam quando ambos os olhos apontam juntos. |
| **Postura da cabeça** (3) | $\text{yaw}, \text{pitch}, \text{roll}$ | Compensam leves movimentos do pescoço. |
| **Interações íris × pose** (2) | $\bar{X}\cdot\text{yaw},\; \bar{Y}\cdot\text{pitch}$ | Combinam olhar + leve giro de cabeça (chave nos cantos). |
| **Abertura ocular** (1) | $\overline{\text{EAR}}$ | Compensa a pálpebra baixar naturalmente quando olhamos para baixo. |

---

### 1.5 Calibração em 13 Pontos: Regressão Ridge + RANSAC

Como cada pessoa tem um formato de rosto e monitor diferentes, a calibração exibe **13 pontos** (começando pelos cantos em 5% e 95% da tela, depois bordas, quadrantes internos e centro). Em cada ponto, dá **1000 ms** para localizar, limpa o buffer, coleta **800 ms** de frames limpos e mostra confirmação verde por **400 ms**.

O objetivo é descobrir uma **receita de 21 pesos** ($\mathbf{w}_X$ para horizontal e $\mathbf{w}_Y$ para vertical) que transforme as 21 pistas do olho na posição exata da tela:

#### A) Regressão Ridge (A Receita Estabilizada)

$$\min_{\mathbf{w}} \; \sum_{i=1}^{N} \big(\mathbf{f}_i \cdot \mathbf{w} - y_i\big)^2 + \lambda \sum_{j=1}^{20} w_j^2 \quad \Longrightarrow \quad \mathbf{w} = \big(X^T X + \lambda I'\big)^{-1} X^T \mathbf{y}$$

> **Em português simples:** a primeira parte pede que o erro nos 13 pontos seja o menor possível. A segunda parte ($\lambda = 0{,}005$, sem penalizar a base $w_0$) funciona como um **"amortecedor"** que evita o *overfitting* (quando o modelo decora ruídos da câmera e cria pesos exagerados). O sistema de 21 equações é resolvido pelo método clássico de **Eliminação de Gauss-Jordan**.

#### B) RANSAC Linear (Ignorando Distrações)

E se a pessoa olhou para o lado durante meio segundo da calibração? Uma regressão comum seria distorcida por esses erros (*outliers*). O **RANSAC** (*Random Sample Consensus*) resolve isso automaticamente:
1. Repete **200 sorteios** de 21 amostras e gera uma receita candidata com Ridge.
2. Conta quantas medições totais concordam com essa receita dentro de uma tolerância de **4% da tela** (*inliers*):
   $$\big|\,\mathbf{w}_{\text{cand}} \cdot \mathbf{f}_i - y_i\,\big| \le 0{,}04$$
3. Escolhe o maior grupo de medições coerentes e **recalcula o modelo final apenas com os dados limpos**, ignorando distrações!

---

### 1.6 Predição em Tempo Real e Suavização EMA Adaptativa

Durante o teste, cada quadro aberto gera a previsão bruta limitada à tela $[0, 1]$:

$$\hat{x}_t = \operatorname{clamp}\!\big(\mathbf{w}_X \cdot \mathbf{f}_t,\; 0,\; 1\big), \qquad \hat{y}_t = \operatorname{clamp}\!\big(\mathbf{w}_Y \cdot \mathbf{f}_t,\; 0,\; 1\big)$$

Em seguida, aplica-se a **EMA Adaptativa (Média Móvel Exponencial Adaptativa)** — um filtro que mistura a posição anterior com a nova, mas muda o peso $\alpha$ dependendo do tamanho do salto $d$:

$$d = \sqrt{(\hat{x}_t - x_{t-1})^2 + (\hat{y}_t - y_{t-1})^2}$$
$$\alpha(d) = \operatorname{clamp}\!\left(0{,}10 + \frac{d}{0{,}15}\cdot(0{,}90 - 0{,}10),\; 0{,}10,\; 0{,}90\right)$$
$$x_t = x_{t-1} + \alpha(d)\cdot(\hat{x}_t - x_{t-1}), \qquad y_t = y_{t-1} + \alpha(d)\cdot(\hat{y}_t - y_{t-1})$$

> **Por que isso é inteligente?**
> - **Olho parado (tremor pequeno, ex. $d = 0{,}01$):** $\alpha \approx 0{,}15$ → absorve **85% da tremedeira** da webcam.
> - **Sacada rápida (salto $\ge 15\%$ da tela):** $\alpha = 0{,}90$ → acompanha **90% do salto imediatamente**, quase sem atraso!

---

### 1.7 Adaptação entre Telas Diferentes e Estimativa de FPS

- **Remapeamento universal:** coordenadas normalizadas são projetadas para a resolução de referência ($W_{\text{ref}} \times H_{\text{ref}}$, padrão `1280×720`) e depois ajustadas à janela do pesquisador pela escala responsiva $s = \operatorname{clamp}\!\left(\min\!\left(\frac{W_{\text{janela}}}{W_{\text{ref}}}, \frac{H_{\text{janela}}}{H_{\text{ref}}}, 1\right), 0{,}1, 2\right)$.
- **FPS estimado da coleta:** usa a **mediana** (imune a travamentos pontuais) dos intervalos $\Delta t_i = t_i - t_{i-1}$:
  $$\text{FPS}_{\text{est}} = \operatorname{round}\!\left(\frac{1000}{\operatorname{mediana}(\Delta t_i)}\right)$$

---

## Parte 2 — Matemática dos Heatmaps (Mapas de Calor)

*Arquivos de referência: `HeatmapRenderer.jsx`, `HeatmapComposition.jsx`, `useHeatmapSessionData.js` e `heatmapUtils.js`.*

### 2.1 Interpolação de Trajetória (*Com Rastro* vs *Sem Rastro*)

Quando o olho dá um salto maior que $d_{\max} = 30\text{ px}$, o modo padrão cria $k = \lfloor d / 30 \rfloor$ pontos intermediários em linha reta para evitar "buracos" na mancha térmica. Para cada passo $j \in \{1, \dots, k\}$ com fração $f_j = \frac{j}{k + 1}$:

$$x_j = \operatorname{round}\!\big(x_{i-1} + f_j(x_i - x_{i-1})\big), \qquad y_j = \operatorname{round}\!\big(y_{i-1} + f_j(y_i - y_{i-1})\big), \qquad t_j = t_{i-1} + f_j(t_i - t_{i-1})$$

- **Modo padrão (com rastro):** peso base $v = 50$ por ponto.
- **Modo "Apenas nos pontos / sem rastro":** desativa a interpolação, aplica RDP ($\varepsilon = 6\text{ px}$) e aumenta o peso para $v = 200$.

### 2.2 Soma de Calor (Kernel Radial do `heatmap.js`)

Cada ponto $(x_k, y_k)$ desenha um "morrinho circular de calor" (**kernel radial**) de raio $R = \max(10,\; 50 \cdot s)$ com núcleo forte e borda suave (`blur = 0.9`). Quando vários pontos caem próximos, suas intensidades se somam e são convertidas para a paleta térmica (**azul → verde → amarelo → vermelho**, opacidade de `0.50` a `0.75`):

$$I(x, y) = \sum_{k=1}^{M} v_k \cdot K\!\left(\frac{\sqrt{(x - x_k)^2 + (y - y_k)^2}}{R}\right), \qquad I_{\text{norm}}(x, y) = \operatorname{clamp}\!\left(\frac{I(x, y)}{200},\; 0,\; 1\right)$$

### 2.3 Modo Vídeo (60 fps) e Modo Fade (Rastro de 3 Segundos)

No player Remotion ($\text{FPS} = 60$), cada frame equivale ao instante $t_{\text{ms}} = \frac{\text{frame}}{60}\times 1000$, e o indicador do olhar desliza suavemente entre duas amostras usando interpolação temporal.

Quando o **Modo Fade (3s)** está ativado, a "tinta térmica" evapora linearmente após 3000 ms:

$$\phi_k(t) = \max\!\left(0,\; 1 - \frac{t_{\text{ms}} - t_k}{3000}\right), \qquad v'_k = v_k \cdot \phi_k(t)$$

---

## Parte 3 — Matemática dos Gráficos de Fixação (Gaze Plots)

*Arquivos de referência: `heatmapUtils.js`, `GazePlot.jsx`, `AnimatedGazePlotOverlay.jsx` e `AnimatedGazePlotSaccades.jsx`.*

### 3.1 Algoritmo I-DT (*Identification by Dispersion Threshold*)

> **Analogia da "Caixinha de 50 pixels":** o sistema coloca um quadrado invisível ao redor dos pontos consecutivos. Enquanto novos pontos couberem numa caixa de até **50 × 50 px**, entende-se que o olho continua fixado naquela região. Se a parada durar **pelo menos 80 ms** (com 2+ pontos), eles viram 1 fixação posicionada no **centroide** (média das coordenadas).

$$D(a, b) = \max\!\Big(\max_{a \le k \le b} x_k - \min_{a \le k \le b} x_k,\;\; \max_{a \le k \le b} y_k - \min_{a \le k \le b} y_k\Big) \le 50\text{ px}$$

$$\text{Fixação Válida} \iff \big(t_{b-1} - t_a \ge 80\text{ ms}\big) \;\land\; \big(m \ge 2\big), \qquad (\bar{x}, \bar{y}) = \left(\operatorname{round}\!\frac{\sum x_k}{m},\;\; \operatorname{round}\!\frac{\sum y_k}{m}\right)$$

### 3.2 Raio Proporcional, Crescimento no Vídeo e Setas Borda a Borda

- **Tamanho do círculo proporcional à duração $\Delta t$** (com compensação do zoom $z$ no modo estático):
  $$R_{\min} = \max\!\left(10,\; \frac{18}{\sqrt{z}}\right), \qquad R_{\max} = \max\!\left(25,\; \frac{45}{\sqrt{z}}\right) \qquad (\text{no vídeo: } 14\text{ a }38\text{ px})$$
  $$R(\Delta t) = R_{\min} + \frac{\Delta t - \Delta t_{\min}}{\Delta t_{\max} - \Delta t_{\min}}\cdot(R_{\max} - R_{\min})$$
- **Crescimento animado no vídeo:** enquanto a fixação acontece, $R_{\text{atual}}(t) = R(\Delta t) \cdot \min\!\left(1,\; \frac{t_{\text{ms}} - t_{\text{início}}}{\Delta t}\right)$.
- **Setas borda a borda:** usando o vetor unitário $\mathbf{u} = \frac{B - A}{\|B - A\|}$ (uma flecha de tamanho 1 apenas para indicar a direção), a seta sai exatamente da borda de $A$ e chega na borda de $B$, sem riscar por cima dos números:
  $$(x_1, y_1) = (x_A + u_x R_A,\; y_A + u_y R_A), \qquad (x_2, y_2) = (x_B - u_x R_B,\; y_B - u_y R_B)$$
- **Revisitas na mesma região (Tooltip):** soma todas as fixações do mesmo participante dentro de um raio de $50\text{ px}$ ($\sqrt{(x_c - x_f)^2 + (y_c - y_f)^2} \le 50$).

---

## Parte 4 — Matemática dos Bubble Maps (Caminhos de Sacada)

*Arquivos de referência: `heatmapUtils.js`, `BubbleCanvas.jsx`, `AnimatedBubbleOverlay.jsx` e `hoverStore.js`.*

### 4.1 Simplificação de Trajetória — Ramer-Douglas-Peucker (RDP)

> **Analogia do GPS:** uma coleta de 10s gera ~600 pontos. O algoritmo **RDP** — o mesmo usado em mapas de GPS para desenhar estradas com menos pontos — traça uma linha reta do início $A$ ao fim $B$ e mede a **distância perpendicular ($d_\perp$, em ângulo reto de 90°)** de cada ponto intermediário até essa reta. Se algum ponto se afasta mais de **$\varepsilon = 6\text{ px}$**, ele marca uma curva real e é preservado; pontos quase alinhados dentro da faixa de 6 px são simplificados!

$$\hat{\mathbf{v}} = \left(\frac{x_B - x_A}{\|\mathbf{v}\|},\; \frac{y_B - y_A}{\|\mathbf{v}\|}\right), \qquad d_{\perp}(P, \overline{AB}) = \left|\,(x_P - x_A)\,\hat{v}_y - (y_P - y_A)\,\hat{v}_x\,\right|$$

- **Se $d_{\max} > 6\text{ px}$:** mantém o ponto mais distante $P_m$ e repete o processo recursivamente nas metades $[A, \dots, P_m]$ e $[P_m, \dots, B]$.
- **Se $d_{\max} \le 6\text{ px}$:** descarta os pontos intermediários e mantém apenas $[A, B]$.

Isso remove cerca de **~70% do excesso de bolhas**, deixando o caminho limpo e fiel às mudanças de direção do olhar.

### 4.2 Zoom Responsivo e Detecção do Mouse (*Hit-Testing*)

- **Raio compensado ao zoom $z$:** $R_{\text{bolha}} = \max\!\left(8,\; \frac{15}{\sqrt{z}}\right)$ *(no vídeo: $12\text{ px}$, pulsando em $15{,}6\text{ px}$ no ponto mais recente)*.
- **Conversão do mouse para o canvas** (mesmo com zoom e arraste):
  $$x_{\text{canvas}} = (c_x - \text{rect.left})\cdot\frac{W_{\text{canvas}}}{\text{rect.width}}, \qquad y_{\text{canvas}} = (c_y - \text{rect.top})\cdot\frac{H_{\text{canvas}}}{\text{rect.height}}$$
  Um círculo $i$ é destacado se $(x_i - x_{\text{canvas}})^2 + (y_i - y_{\text{canvas}})^2 \le R_i^2$ (com margem extra de $6\text{ px}$ de tela para facilitar o apontamento).

---

## Resumo das Constantes do Sistema

| Parâmetro | Valor | Onde atua |
|---|---:|---|
| Pontos de calibração | `13` pontos | Calibração (`eyeTrackingMath.js`) |
| Pistas faciais (*features*) | `21` variáveis | Regressão do olhar (`useEyeTracking.js`) |
| Limiares EAR (`OPEN` / `PRE_BLINK` / `CLOSED`) | `0.26` / `0.22` / `0.16` | Detecção de piscada |
| Recuperação pós-piscada | `5` frames | Congelamento temporário após reabrir o olho |
| Regularização Ridge ($\lambda$) | `0.005` | Evita *overfitting* sem penalizar a base |
| RANSAC | `200` iterações / `4%` | Ignora distrações na calibração |
| EMA Adaptativa ($\alpha_{\min}, \alpha_{\max}, d_{\text{limiar}}$) | `0.1`, `0.9`, `0.15` | Remove tremor sem atrasar sacadas |
| Interpolação Heatmap | `30 px` | Preenchimento do rastro térmico |
| Raio / Blur / Opacidade (Heatmap) | `max(10, 50·s)` / `0.9` / `0.5–0.75` | Renderização `heatmap.js` |
| Modo Fade / FPS (Vídeo) | `3000 ms` / `60 fps` | Animação temporal Remotion |
| I-DT (Dispersão / Duração mínima) | `50 px` / `80 ms` | Detecção de fixações (Gaze Plot) |
| Raio de revisitas na região | `50 px` | Tooltip de região no Gaze Plot |
| Tolerância RDP ($\varepsilon$) | `6 px` | Simplificação de Bubble Maps |

---

## Referências Externas e Leituras Recomendadas

- **Google MediaPipe — Face Landmarker:** [ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) *(documentação oficial com demonstração da malha de 478 pontos)*
- **Ramer-Douglas-Peucker (com GIF animado):** [en.wikipedia.org/wiki/Ramer–Douglas–Peucker_algorithm](https://en.wikipedia.org/wiki/Ramer%E2%80%93Douglas%E2%80%93Peucker_algorithm)
- **RANSAC (explicação visual de inliers e outliers):** [en.wikipedia.org/wiki/Random_sample_consensus](https://en.wikipedia.org/wiki/Random_sample_consensus)
- **Algoritmo I-DT — Salvucci & Goldberg (2000):** [dl.acm.org/doi/10.1145/355017.355028](https://dl.acm.org/doi/10.1145/355017.355028)
- **heatmap.js (exemplos interativos):** [patrick-wied.at/static/heatmapjs/](https://www.patrick-wied.at/static/heatmapjs/)
- **Remotion (documentação oficial):** [remotion.dev/docs/](https://www.remotion.dev/docs/)
