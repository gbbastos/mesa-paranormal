# Mesa Paranormal

Ferramenta do grupo para jogar RPG de investigação paranormal online: fichas de agentes, campanhas com convite,
rolagens e log em tempo real, escudo do mestre, combates, mesa virtual, catálogo de ameaças,
compêndio do livro para o grupo, homebrew, overlays para live (OBS) e importação dos dados do site antigo.

> Este é um conteúdo não oficial, publicado sob a Licença da Comunidade de Ordem Paranormal.
> Contém material gerado por inteligência artificial.
>
> O código do site não traz textos dos livros. O **Compêndio** (rituais, ameaças, poderes, itens,
> origens, classes e perícias) é importado por um script para o banco de dados do seu projeto e só
> um grupo fechado de até 10 pessoas consegue ler, como permite a licença para uso caseiro.
> Conteúdo de parceiros do site antigo (Toca dos Monstros, Culto da Criação, Marcas Fragmentadas,
> Arquivos Confidenciais e armas de criadores) não é importado.

## Antes de tudo: salve seus dados do site antigo

Enquanto o site antigo estiver no ar, **cada pessoa do grupo** faz:

1. Abra o site antigo no computador e entre com a conta Google.
2. Aperte `F12`, vá na aba **Console** (se o navegador pedir, digite `allow pasting` e Enter).
3. Cole todo o conteúdo de [`public/exportar-dados-cris.js`](public/exportar-dados-cris.js) e aperte Enter.
4. Guarde o arquivo `cris-backup-AAAA-MM-DD.json` que vai ser baixado.

Depois, no Mesa Paranormal, vá em **Importar** e envie esse arquivo. Das campanhas em que você
era mestre vêm junto as anotações, as fichas de investigação, as últimas 200 mensagens do log
(sem as rolagens secretas), as cenas da mesa virtual com os tokens e os combates salvos.

## Testar agora, sem configurar nada

```bash
npm install
npm run dev
```

Abra http://localhost:5173. Sem o Firebase configurado o app roda em **modo demonstração**:
os dados ficam só no seu navegador (bom para ver como é, não para jogar em grupo).

## Colocar no ar para o grupo (grátis, sem cartão)

### Jeito mais fácil: pelo Cloud Shell (no navegador)

1. Crie o projeto no [console do Firebase](https://console.firebase.google.com).
2. **Authentication** → Vamos começar → *Método de login* → **Google** → Ativar → Salvar.
3. Abra o [Cloud Shell](https://shell.cloud.google.com) (ícone de terminal no topo do console do Google Cloud) e rode:
   ```bash
   git clone https://github.com/gbbastos/mesa-paranormal && cd mesa-paranormal && bash scripts/publicar.sh
   ```
   O script cria o app Web e o banco de dados (se faltarem), baixa a configuração, gera o site e
   publica junto com as regras de segurança. No fim ele mostra o endereço do site.
   Para publicar uma atualização depois: `cd mesa-paranormal && git pull && bash scripts/publicar.sh`.
4. Entre no site uma vez com a sua conta Google. Depois, no Cloud Shell, traga o Compêndio:
   ```bash
   bash scripts/importar-compendio.sh
   ```
   O script baixa o conteúdo oficial do livro do site antigo, guarda uma cópia em
   `~/compendio-cris.json` (fora do repositório; não publique esse arquivo) e envia para o seu banco.
   Você fica como administrador do grupo; na página **Compêndio** do site, botão **Grupo**, adicione
   até 9 amigos (cada um precisa ter entrado no site uma vez). Se o site antigo já tiver saído do ar,
   use a cópia: `bash scripts/importar-compendio.sh --arquivo ~/compendio-cris.json`.
5. Depois que o grupo importar os backups, copie as imagens (fotos das fichas, capas, fundos de
   cena, tokens, ameaças) que ainda estão no site antigo para o seu banco, antes que ele saia do ar:
   ```bash
   bash scripts/copiar-imagens-cris.sh
   ```
   Pode rodar de novo sempre que alguém importar algo; o que já foi copiado é pulado.
   Para só ver o que seria feito: `bash scripts/copiar-imagens-cris.sh --simular`.

### Jeito manual

O app usa o Firebase do Google no **plano Spark (gratuito)**: login, banco de dados em tempo
real e hospedagem. As imagens ficam comprimidas dentro do próprio banco, então não é preciso
o Storage nem cadastrar cartão. Se um dia passar do limite grátis, o Firebase não cobra: só
bloqueia até o dia seguinte.

1. Entre em https://console.firebase.google.com e clique em **Criar projeto**
   (pode desligar o Google Analytics). O projeto já nasce no plano Spark.
2. **Criação → Authentication** → Vamos começar → em *Método de login* ative **Google**
   (escolha um e-mail de suporte e salve).
3. **Criação → Firestore Database** → Criar banco de dados → local `southamerica-east1`
   (São Paulo) → **Iniciar no modo de produção**.
4. Engrenagem ⚙ → **Configurações do projeto** → em *Seus apps*, clique no ícone **Web** (`</>`),
   dê um apelido e registre (não precisa marcar Hosting aqui). Copie os valores de `firebaseConfig`.
5. Na pasta do projeto, copie `.env.example` para `.env` e preencha com esses valores.
6. Publique (precisa do [Node.js](https://nodejs.org) instalado):
   ```bash
   npm install
   npx firebase login
   npx firebase use --add        # escolha o projeto criado; apelido: default
   npm run deploy                # gera o site e envia o site + as regras de segurança
   ```
7. Abra o endereço que aparece no final (`https://SEU-PROJETO.web.app`), entre com o Google,
   crie a campanha e mande o link de convite para o grupo.

Se o login reclamar de domínio não autorizado: **Authentication → Configurações →
Domínios autorizados** e adicione o domínio do site.

Para atualizar o site depois de uma mudança no código, rode `npm run deploy` de novo.

## Funcionalidades

| Área | O que tem |
|---|---|
| Agentes | Criação em 4 passos (atributos, origem, classe, toques finais); ficha com PV/PE/SAN ou Determinação (PD), defesa, esquiva, bloqueio, carga, DT de rituais e PE por rodada calculados pelo NEX; perícias com treino; ataques com crítico; habilidades, rituais e inventário com limite por patente; condições; marcas de morrendo/enlouquecendo; bônus manuais para qualquer valor; duplicar e exportar |
| Dados | Qualquer fórmula (`2d6+3`, `3d20kh1+5`, `2d20kl1`, `1d8+FOR`); testes do sistema (rola N d20 pelo atributo, fica com o maior; atributo 0 rola 2 e fica com o menor); crítico multiplica só os dados |
| Campanhas | Link de convite (pode gerar um novo), participantes, agentes da campanha, log em tempo real com as últimas 200 mensagens |
| Escudo do mestre | PV/PE/SAN de todos editáveis, condições, teste em grupo (secreto ou público), rolagem secreta, anotações privadas, tabela de DTs |
| Combate | Monta o encontro com agentes e ameaças do catálogo, iniciativa automática, turnos e rodadas, dano/cura, condições, ameaças ocultas até o mestre revelar |
| Mesa virtual | Cenas com imagem de fundo e grade, tokens dos agentes/ameaças/livres, arrastar ou mover com as setas, distância em metros, zoom, cena ativa escolhida pelo mestre |
| Ameaças | Catálogo do grupo (Compêndio + homebrew) com filtro por elemento e VD; ações roláveis |
| Compêndio | Rituais, ameaças, habilidades/poderes (de classe, trilha, origem e paranormais), itens e armas, origens, classes e perícias, com busca e filtros; adiciona à ficha (arma vira ataque) e as ameaças aparecem no combate e na mesa virtual; só o grupo fechado (até 10 pessoas) vê |
| Homebrew | Rituais, itens, habilidades e ameaças; públicos ou privados; copiar de outra pessoa; inserir direto na ficha |
| Live (OBS) | `/agente/ID/live` (cartão) e `/agente/ID/live/pv`, `/pe`, `/san`, `/pd` (barras), fundo transparente, atualiza ao vivo |
| Importar | Backup do site antigo: fichas (mantendo os valores máximos e atuais), homebrews e campanhas em que você era mestre (com log, cenas e tokens, combates e fichas de investigação); script para copiar as imagens |

Diferenças em relação ao site antigo: não há limites de quantidade (a ferramenta é de vocês),
não há anúncios nem blog, e os sistemas de parceiros (Invazores, Brutal, Oblivio, Despertados)
não foram incluídos.

## Como funciona por trás

- **Front-end:** Vue 3 + Vite, sem servidor próprio.
- **Firebase (plano gratuito):** login com Google e Firestore com atualização em tempo real
  (`onSnapshot`). Imagens são comprimidas no navegador (WebP, até ~700 KB; retratos 512 px,
  mapas 1600 px) e guardadas na coleção `images`, sem precisar do Storage.
- **Segurança no servidor:** [`firestore.rules`](firestore.rules) define quem lê e escreve o quê
  (só membros veem a campanha, entrar exige o código do convite, anotações do mestre são privadas,
  jogador só move os próprios tokens etc.). Isso vale mesmo para quem tentar burlar pelo console.
- **Gravação parcial:** a ficha grava só os campos alterados, então mestre e jogador podem mexer
  na mesma ficha ao mesmo tempo sem um apagar o outro.
- Estrutura: `characters`, `campaigns` (com `log`, `combats`, `board`, `tokens`, `private`),
  `homebrew`, `images`, `users`.

## Desenvolvimento

```bash
npm test             # regras do jogo, dados, importação
npm run test:rules   # regras de segurança no emulador do Firebase (precisa de Java)
npm run emulators    # emuladores locais (login e banco)
npm run dev:emu      # app ligado aos emuladores; o login pede só um nome
```

Para testar o Compêndio nos emuladores (depois de entrar no app com o nome "Gabriel"):

```bash
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
  ADMIN_EMAIL=emu-gabriel@example.com node scripts/compendio/importar.mjs --projeto demo-mesa
```
