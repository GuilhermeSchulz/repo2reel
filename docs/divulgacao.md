# Plano de divulgação do repo2reel

Tudo aqui é público e só acontece quando você disser sim. Nada foi publicado.

## Antes do lançamento (uma vez)

1. **Repositório público** em github.com/GuilhermeSchulz/repo2reel, com descrição, site (o README) e tópicos: `demo-video`, `gif`, `linkedin`, `playwright`, `ffmpeg`, `agent-skills`, `claude-code`, `screen-recording`, `developer-tools`, `portfolio`.
2. **Imagem de prévia social** (Settings > Social preview): um quadro do vídeo 16:9 com o título. Ela aparece quando o link é compartilhado.
3. **Publicar no npm** com a sua conta (`npm login` e `npm publish`). O README usa `npx repo2reel`, que só funciona depois disso. Até lá, funciona `npx github:GuilhermeSchulz/repo2reel`.
4. **Release v0.1.0** no GitHub com o GIF e uma lista curta do que faz.
5. **Vídeo de exemplo**: o do OnlyPets, que já está no seu LinkedIn, é a melhor prova. Ele foi feito com o gravador que deu origem ao repo2reel, então o texto diz isso com essas palavras, sem afirmar que saiu do repo2reel em si. Se preferir um vídeo 100% do repo2reel, use o do Taskboard (já pronto).

## Ordem sugerida

| Dia | Onde | Por quê |
|---|---|---|
| 1 (terça a quinta, 10h a 12h de Brasília) | Show HN | Pico de manhã nos EUA. É o que mais traz estrelas de uma vez. |
| 1, à tarde | LinkedIn: post de lançamento separado (inglês e português), com o vídeo do OnlyPets | Seu público já viu o post do OnlyPets; agora mostra como ele foi feito. Vídeo nativo no feed rende mais que link. |
| 1 | r/SideProject e r/ClaudeAI | Aceitam projetos próprios; no r/ClaudeAI use a etiqueta de projeto feito com o Claude. |
| Sábado seguinte | r/webdev (Showoff Saturday) | Lá só pode divulgar projeto no sábado. |
| Semana 1 | Diretórios de skills e listas "awesome" | Tráfego constante e baixo esforço. |
| Semana 2 | Artigo no dev.to: "Como fiz a rolagem ficar a 60 qps em qualquer máquina" | Conteúdo técnico atrai quem dá estrela. |

Responda todos os comentários no primeiro dia: isso mantém o post no topo no HN e no Reddit.

## Diretórios e listas

- **skills.sh**: indexa sozinho quando alguém instala com `npx skills add GuilhermeSchulz/repo2reel`. Instale você mesmo uma vez.
- **agentskills.so**, **claudemarketplaces.com**, **skillsmp.com**, **mcpmarket.com (aba Skills)**, **tessl.io registry**: cadastro do link do repositório.
- **Listas no GitHub** (PR adicionando uma linha): `ComposioHQ/awesome-claude-skills`, `hesreallyhim/awesome-claude-code`, e listas de ferramentas de demo/GIF. Leia as regras de cada uma antes.
- Depois de algumas estrelas: Product Hunt (precisa de imagens e de um dia dedicado).

## Textos prontos

### Show HN

**Título:** Show HN: repo2reel – turn your web app into a 60fps demo reel and a LinkedIn post

**Texto:**

> I kept not posting my side projects because making a decent demo video took an afternoon. repo2reel is a CLI and an agent skill: you describe a few steps (or let Claude Code / Codex write them), it drives your app in Chromium and renders 4:5, 9:16, 1:1, 16:9 and a GIF with a browser or phone frame, captions and transitions.
>
> The part I'm happiest with: scrolling and cursor moves are captured frame by frame (set position, wait for paint, screenshot), so they're exactly 60 fps even on a slow CI runner. Clicks and typing use Chrome's screencast in slow motion and get sped back up.
>
> It also collects facts from the repo (stack, README, what each scene shows) so the agent writes a post that only claims what the video shows.
>
> MIT, Node + Playwright + ffmpeg. Feedback welcome, especially on the config format.

### Reddit (r/SideProject, r/ClaudeAI)

**Título:** I made a tool that turns any web app into a demo video in every social format (and writes the post)

> Making demo videos was the reason my side projects never got shared, so I automated it. You write a few steps or let your coding agent do it, run `npx repo2reel`, and get LinkedIn, Reels, square and 16:9 videos plus a README GIF, with smooth 60 fps scrolling. The video at the top was made by it.
>
> Open source (MIT): github.com/GuilhermeSchulz/repo2reel
>
> What would you want it to record next?

### LinkedIn: lançamento com o vídeo do OnlyPets (inglês)

Anexe o vídeo completo do OnlyPets (4:5). Se o post do OnlyPets ainda estiver recente, comente nele com o link deste.

> Remember the OnlyPets demo I posted? I didn't record or edit a second of it.
>
> A script drove the app in a real browser and rendered the video: the phone frame, captions, transitions, smooth scrolling. I turned that script into an open-source tool so anyone can do the same with their project.
>
> It's called repo2reel:
> → describe a few steps, or let your coding agent write them
> → get LinkedIn, Reels, square and 16:9 videos plus a README GIF
> → scrolling stays smooth at 60 fps, even on a slow machine
> → it drafts the post from what the video actually shows
>
> Works on its own from the terminal or as a skill for Claude Code and other coding agents.
>
> What project would you record with it?
>
> #opensource #webdev #buildinpublic #javascript

Primeiro comentário: github.com/GuilhermeSchulz/repo2reel (feedback e estrelas são bem-vindos)

### LinkedIn: lançamento com o vídeo do OnlyPets (português)

> Lembra do vídeo do OnlyPets que postei? Não gravei nem editei nenhum segundo dele.
>
> Um script navegou no app num navegador de verdade e montou o vídeo: moldura de celular, legendas, transições, rolagem lisa. Transformei esse script numa ferramenta de código aberto para qualquer pessoa fazer o mesmo com o próprio projeto.
>
> O nome é repo2reel:
> → você descreve alguns passos, ou deixa o seu agente de código escrever
> → recebe vídeos para o feed, Reels, quadrado e 16:9, além de um GIF para o README
> → a rolagem fica lisa a 60 quadros por segundo, mesmo em máquina fraca
> → ele escreve o rascunho do post a partir do que o vídeo mostra
>
> Funciona sozinho pelo terminal ou como skill do Claude Code e de outros agentes.
>
> Que projeto você gravaria com ele?
>
> #opensource #desenvolvimentoweb #programação #buildinpublic

Primeiro comentário: github.com/GuilhermeSchulz/repo2reel

### LinkedIn sem o OnlyPets (inglês, para depois ou outro público)

> Every side project I never posted had the same problem: the demo video.
>
> Recording, re-recording, cropping, captions, four aspect ratios. An afternoon for 30 seconds of video.
>
> So I built repo2reel, an open-source tool that does it from the terminal:
> → drives your app in a real browser
> → renders LinkedIn, Reels, square and 16:9 versions with captions and transitions
> → keeps scrolling smooth at 60 fps, even on a slow machine
> → drafts the post from what the video actually shows
>
> The video in this post was made by it.
>
> It also works as a skill for Claude Code and other coding agents: you ask for a demo reel and it picks what to show.
>
> What would you record with it?
>
> #opensource #webdev #buildinpublic #javascript

Primeiro comentário: github.com/GuilhermeSchulz/repo2reel (feedback e estrelas são bem-vindos)

### LinkedIn sem o OnlyPets (português)

> Todo projeto pessoal que eu não postei travou no mesmo ponto: o vídeo de demonstração.
>
> Gravar, regravar, cortar, legendar, exportar em quatro formatos. Uma tarde para 30 segundos de vídeo.
>
> Então fiz o repo2reel, uma ferramenta de código aberto que faz isso pelo terminal:
> → navega no seu app num navegador de verdade
> → gera versões para o feed, Reels, quadrado e 16:9, com legendas e transições
> → mantém a rolagem lisa a 60 quadros por segundo, mesmo em máquina fraca
> → escreve o rascunho do post a partir do que o vídeo mostra
>
> O vídeo deste post foi feito por ele.
>
> Também funciona como skill do Claude Code e de outros agentes: você pede um vídeo de demonstração e ele escolhe o que mostrar.
>
> O que você gravaria com ele?
>
> #opensource #desenvolvimentoweb #programação #buildinpublic

Primeiro comentário: github.com/GuilhermeSchulz/repo2reel

## O que acompanhar

- Estrelas por dia (aba Insights > Traffic do repositório mostra de onde vem o acesso).
- Issues e perguntas: responder rápido no começo conta muito.
- Se algo quebrar em Windows ou Mac, priorize: os testes aqui rodaram só em Linux.
