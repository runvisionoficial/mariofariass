# RunVision — Treino Híbrido

Sistema de treino híbrido (corrida + musculação) em **HTML, CSS e JavaScript puros**,
sem frameworks e sem backend. Visual preto e laranja escuro, feito para celular.

## O que ele faz

- **Abertura animada** com a logo da águia e botão **START**.
- **Formulário interativo**, uma pergunta por tela: sexo, idade, altura, peso, físico atual,
  ponto de partida, equipamentos, maior distância já corrida, objetivo, o que falta para
  atingir o corpo desejado e explicação do treino híbrido.
- **Plano híbrido de 4 semanas** gerado por regras: musculação e corrida equilibradas conforme
  dias disponíveis, objetivo, nível e equipamentos, com progressão semanal, semana de descarga
  e perna pesada nunca na véspera da corrida longa.
- **Dashboard só com o plano**: treino de hoje, botão para concluir e a semana atual.
- **Perfil com medidas mensais**: peso, cintura, peito, braço, coxa e quadril, com histórico,
  diferença para o mês anterior e evolução do peso.
- Estimativas de calorias, proteína, água e ritmos de corrida.

## Estrutura

```
runvision-web/
├── index.html          # página única do sistema
├── css/
│   └── style.css       # todo o visual
├── js/
│   └── app.js          # formulário, geração do plano, dashboard e perfil
├── assets/
│   └── logo-aguia.webp # logo do RunVision
└── README.md
```

## Como abrir localmente

É só abrir o arquivo `index.html` no navegador (duplo clique). Não precisa instalar nada.

Se preferir servir por um servidor local:

```bash
cd runvision-web
python3 -m http.server 8000
# depois abra http://localhost:8000
```

## Como publicar no GitHub Pages

1. Crie um repositório no GitHub (por exemplo, `runvision`).
2. Envie **o conteúdo desta pasta** (`index.html`, `css/`, `js/`, `assets/`, `README.md`)
   para a raiz do repositório:

   ```bash
   git init
   git add .
   git commit -m "RunVision: sistema de treino híbrido"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/runvision.git
   git push -u origin main
   ```

3. No GitHub, abra **Settings → Pages**.
4. Em **Build and deployment**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.
5. Salve. Em alguns minutos o sistema estará em
   `https://SEU-USUARIO.github.io/runvision/`.

## Onde ficam os dados

Todos os dados (perfil, plano, treinos concluídos e medidas) ficam salvos no
**localStorage do navegador** de quem usa. Nada é enviado para servidor nenhum.

Isso significa que:

- Cada pessoa que abrir o site tem seus próprios dados, no próprio aparelho.
- Limpar os dados do navegador apaga o plano e as medidas salvas.
- Trocar de aparelho não leva os dados junto (não há conta nem sincronização).

## Observação de saúde

Os planos e estimativas são orientações gerais geradas por regras simples e não substituem
a avaliação de profissionais de educação física, nutrição ou saúde. Se você informou dor ou
limitação, o plano reduz o impacto das corridas — mas procure um profissional se a dor
persistir ou aumentar.
