# Mesa Paranormal

Ferramenta do grupo para jogar Ordem Paranormal online: fichas de agentes, campanhas com convite,
rolagens e log em tempo real, escudo do mestre, combates, mesa virtual, catálogo de ameaças,
homebrew, overlays para live (OBS) e importação dos dados do site antigo.

> Projeto de fãs, sem ligação oficial com a Jambô ou com Ordem Paranormal. O app traz só as
> regras e números que a ficha precisa para calcular; textos de rituais, itens e criaturas dos
> livros não vêm incluídos. Cadastre-os no Homebrew ou importe do backup do site antigo.

## Antes de tudo: salve seus dados do site antigo

Enquanto o site antigo estiver no ar, **cada pessoa do grupo** faz:

1. Abra o site antigo no computador e entre com a conta Google.
2. Aperte `F12`, vá na aba **Console** (se o navegador pedir, digite `allow pasting` e Enter).
3. Cole todo o conteúdo de [`public/exportar-dados-cris.js`](public/exportar-dados-cris.js) e aperte Enter.
4. Guarde o arquivo `cris-backup-AAAA-MM-DD.json` que vai ser baixado.

Depois, no Mesa Paranormal, vá em **Importar** e envie esse arquivo.

## Testar agora, sem configurar nada

```bash
npm install
npm run dev
```

Abra http://localhost:5173. Sem o Firebase configurado o app roda em **modo demonstração**:
os dados ficam só no seu navegador (bom para ver como é, não para jogar em grupo).

## Colocar no ar para o grupo (grátis)

O app usa o Firebase do Google (login, banco de dados em tempo real, imagens e hospedagem).
Para um grupo de amigos, o plano gratuito sobra.

1. Entre em https://console.firebase.google.com e clique em **Criar projeto** (pode desligar o Analytics).
2. **Authentication** → Começar → em *Método de login* ative **Google**.
3. **Firestore Database** → Criar banco de dados → modo de produção → região `southamerica-east1` (São Paulo).
4. **Storage** → Começar (para imagens). *Observação: o Google passou a pedir o plano Blaze
   (pago por uso, com cota grátis) para usar o Storage em projetos novos. Se não quiser ativar,
   pule este passo: tudo funciona, só o envio de imagens não. Dá para colar links de imagens.*
5. Engrenagem → **Configurações do projeto** → *Seus apps* → ícone **Web** (`</>`) → registre o app.
   Copie os valores de `firebaseConfig`.
6. Na pasta do projeto, copie `.env.example` para `.env` e preencha com esses valores.
7. Publique:
   ```bash
   npm install
   npx firebase login
   npx firebase use --add        # escolha o projeto criado
   npm run deploy                # gera o site e envia site + regras de segurança
   ```
   Se pulou o Storage, use `npm run build && npx firebase deploy --only hosting,firestore`.
8. Abra o endereço que aparece no final (`https://SEU-PROJETO.web.app`), entre com o Google,
   crie a campanha e mande o link de convite para o grupo.

Se o login reclamar de domínio não autorizado: **Authentication → Configurações →
Domínios autorizados** e adicione o domínio do site.

## Funcionalidades

| Área | O que tem |
|---|---|
| Agentes | Criação em 4 passos (atributos, origem, classe, toques finais); ficha com PV/PE/SAN ou Determinação (PD), defesa, esquiva, bloqueio, carga, DT de rituais e PE por rodada calculados pelo NEX; perícias com treino; ataques com crítico; habilidades, rituais e inventário com limite por patente; condições; marcas de morrendo/enlouquecendo; bônus manuais para qualquer valor; duplicar e exportar |
| Dados | Qualquer fórmula (`2d6+3`, `3d20kh1+5`, `2d20kl1`, `1d8+FOR`); testes do sistema (rola N d20 pelo atributo, fica com o maior; atributo 0 rola 2 e fica com o menor); crítico multiplica só os dados |
| Campanhas | Link de convite (pode gerar um novo), participantes, agentes da campanha, log em tempo real com as últimas 200 mensagens |
| Escudo do mestre | PV/PE/SAN de todos editáveis, condições, teste em grupo (secreto ou público), rolagem secreta, anotações privadas, tabela de DTs |
| Combate | Monta o encontro com agentes e ameaças do catálogo, iniciativa automática, turnos e rodadas, dano/cura, condições, ameaças ocultas até o mestre revelar |
| Mesa virtual | Cenas com imagem de fundo e grade, tokens dos agentes/ameaças/livres, arrastar ou mover com as setas, distância em metros, zoom, cena ativa escolhida pelo mestre |
| Ameaças | Catálogo do grupo com filtro por elemento e VD; ações roláveis |
| Homebrew | Rituais, itens, habilidades e ameaças; públicos ou privados; copiar de outra pessoa; inserir direto na ficha |
| Live (OBS) | `/agente/ID/live` (cartão) e `/agente/ID/live/pv`, `/pe`, `/san`, `/pd` (barras), fundo transparente, atualiza ao vivo |
| Importar | Backup do site antigo: fichas (mantendo os valores máximos e atuais), homebrews e campanhas em que você era mestre |

Diferenças em relação ao site antigo: não há limites de quantidade (a ferramenta é de vocês),
não há anúncios nem blog, e os sistemas de parceiros (Invazores, Brutal, Oblivio, Despertados)
não foram incluídos.

## Como funciona por trás

- **Front-end:** Vue 3 + Vite, sem servidor próprio.
- **Firebase:** login com Google, Firestore com atualização em tempo real (`onSnapshot`) e Storage
  para imagens (comprimidas no navegador antes do envio).
- **Segurança no servidor:** [`firestore.rules`](firestore.rules) define quem lê e escreve o quê
  (só membros veem a campanha, entrar exige o código do convite, anotações do mestre são privadas,
  jogador só move os próprios tokens etc.). Isso vale mesmo para quem tentar burlar pelo console.
- **Gravação parcial:** a ficha grava só os campos alterados, então mestre e jogador podem mexer
  na mesma ficha ao mesmo tempo sem um apagar o outro.
- Estrutura: `characters`, `campaigns` (com `log`, `combats`, `board`, `tokens`, `private`),
  `homebrew`, `users`.

## Desenvolvimento

```bash
npm test             # regras do jogo, dados, importação
npm run test:rules   # regras de segurança no emulador do Firebase (precisa de Java)
npm run emulators    # emuladores locais (login, banco, imagens)
npm run dev:emu      # app ligado aos emuladores; o login pede só um nome
```
