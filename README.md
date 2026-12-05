# 🐍 Cobra Rolante

Jogo de plataforma 2D para navegador, feito em HTML, CSS e JavaScript puro (sem dependências e sem build).
Funciona no computador (teclado) e no celular (botões na tela).

Leve a cobra até o **Ovo Dourado** no fim da fase, desviando de espinhos e besouros.

## Controles

| Ação | Teclado | Celular |
|------|---------|---------|
| Andar | ← → / A D | ◀ ▶ |
| Pular | Espaço / ↑ / W | ▲ PULAR |
| Virar bola / voltar a ser cobra | ↓ / S / Shift | ● BOLA |
| Teia (segure para balançar) | X / J / K | 🕸 TEIA |
| Pausar | Esc / P | botão ❚❚ |

### Habilidades
- **Bola**: rola mais rápido, passa por túneis baixos e derruba besouros quando está rápida.
- **Pulo**: segure para pular mais alto. Também dá para pular em cima dos besouros.
- **Teia**: mira sozinha no gancho dourado mais próximo (ou num bloco acima e à frente). Segure para balançar, use ◀ ▶ para ganhar impulso e solte (ou pule) para ser lançado.

### As fases
**Fase 1: Campo**: degrau e buraco com espinhos → túnel baixo (só como bola) → besouros → buraco grande com gancho → checkpoint → escalada sobre espinhos → teias encadeadas → túnel com besouro → Ovo Dourado. 15 ovos.

**Fase 2: Caverna**: aqui a teia gruda no teto, em qualquer lugar (um ✕ mostra onde ela vai grudar). Buraco para atravessar de teia → plataforma móvel → morcegos voando → elevador até o alto de um paredão → túnel com besouro → checkpoint → abismo longo com teia e plataforma → plataformas que caem quando você pisa → Ovo Dourado. 16 ovos.

Na tela inicial dá para escolher a fase. Ao terminar uma fase aparece o botão **Próxima fase**.

## Rodar localmente
Abra o `index.html` no navegador, ou sirva a pasta:

```bash
python3 -m http.server 8000
# acesse http://localhost:8000
```

## Publicar no GitHub Pages
1. Faça o merge destes arquivos no branch `main`.
2. No GitHub, vá em **Settings → Pages**.
3. Em **Build and deployment**, escolha **Source: Deploy from a branch**, branch `main`, pasta `/ (root)` e clique em **Save**.
4. Em um ou dois minutos o jogo estará em `https://<seu-usuario>.github.io/snake_game/`.

O arquivo `.nojekyll` já está incluído para o GitHub servir os arquivos sem processá-los.

## Arquivos
- `index.html`: página, HUD, telas e botões de toque
- `style.css`: layout e controles na tela
- `game.js`: fase, física, teia, inimigos, desenho e sons
- `manifest.json` e `icon.svg`: permitem adicionar à tela inicial do celular
